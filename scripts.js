// Progressive enhancements only: the page is fully usable without JavaScript.
// Shared by the English page (/) and the French page (/fr/).
var SITE = (function () {
    var lang = document.documentElement.lang === 'fr' ? 'fr' : 'en';
    var src = document.currentScript && document.currentScript.src;
    return {
        lang: lang,
        // Site root, so assets resolve from / and from /fr/ alike.
        base: src ? src.replace(/scripts\.js(\?.*)?$/, '') : '',
        t: function (en, fr) { return lang === 'fr' ? fr : en; }
    };
})();

(function () {
    'use strict';

    var root = document.documentElement;
    var toggle = document.getElementById('theme-switch');
    var stateLabel = document.getElementById('theme-switch-state');

    function currentTheme() {
        return root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    }

    function render() {
        var light = currentTheme() === 'light';
        toggle.setAttribute('aria-pressed', light ? 'true' : 'false');
        stateLabel.textContent = light ? SITE.t('(currently light)', '(mode clair actif)') : SITE.t('(currently dark)', '(mode sombre actif)');
    }

    if (toggle) {
        toggle.hidden = false; // only shown when it can work
        render();
        toggle.addEventListener('click', function () {
            var next = currentTheme() === 'light' ? 'dark' : 'light';
            root.setAttribute('data-theme', next);
            try { localStorage.setItem('theme', next); } catch (e) {}
            render();
        });
    }

    // Expand collapsed sections when printing so nothing is lost on paper.
    var reopened = [];
    window.addEventListener('beforeprint', function () {
        document.querySelectorAll('details:not([open])').forEach(function (d) {
            d.open = true;
            reopened.push(d);
        });
    });
    window.addEventListener('afterprint', function () {
        reopened.forEach(function (d) { d.open = false; });
        reopened = [];
    });
})();

// ==========================================================================
// CV request: form + human check, then the PDF is generated in the browser.
// No CV file is published on the site, so there is no direct URL to scrape.
// ==========================================================================
(function () {
    'use strict';

    // Paste your Web3Forms access key here (free at https://web3forms.com,
    // enter the address that should receive requests). The key is safe to
    // publish: it only lets this form send mail to you.
    var WEB3FORMS_KEY = 'd1de2606-37d3-4a2e-88cb-7eaa23cbe2d6';

    var MIN_FILL_MS = 4000;      // humans need a few seconds to fill the form
    var CAPTCHA_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

    var dialog = document.getElementById('cv-dialog');
    if (!dialog || typeof dialog.showModal !== 'function') return; // links fall back to #cv

    var form = document.getElementById('cv-form');
    var success = document.getElementById('cv-success');
    var errorBox = document.getElementById('cv-error');
    var submitBtn = document.getElementById('cv-submit');
    var canvas = document.getElementById('cv-captcha');
    var captchaInput = document.getElementById('cv-captcha-input');
    var openLink = document.getElementById('cv-open');
    var downloadLink = document.getElementById('cv-download');

    var captchaCode = '';
    var openedAt = 0;
    var blobUrl = null;
    var jsPdfPromise = null;
    // Passing the check is remembered only while this page stays open:
    // nothing is stored in the browser, so a reload or a language switch asks again.
    var verified = false;

    function rand(min, max) { return Math.random() * (max - min) + min; }

    function drawCaptcha() {
        var ctx = canvas.getContext('2d');
        var w = canvas.width, h = canvas.height, i;
        var buf = new Uint32Array(5);
        (window.crypto || window.msCrypto).getRandomValues(buf);
        captchaCode = '';
        for (i = 0; i < 5; i++) captchaCode += CAPTCHA_CHARS[buf[i] % CAPTCHA_CHARS.length];

        ctx.fillStyle = '#FAF9EF';
        ctx.fillRect(0, 0, w, h);
        for (i = 0; i < 90; i++) {
            ctx.fillStyle = 'rgba(20,53,101,' + rand(0.1, 0.4) + ')';
            ctx.fillRect(rand(0, w), rand(0, h), 2, 2);
        }
        for (i = 0; i < 5; i++) {
            ctx.save();
            ctx.font = 'bold ' + Math.round(rand(24, 30)) + 'px "DejaVu Sans Mono", Menlo, monospace';
            ctx.fillStyle = ['#143565', '#18592B', '#464A4B', '#7A1F1F'][i % 4];
            ctx.translate(18 + i * 32, h / 2 + rand(-4, 8));
            ctx.rotate(rand(-0.45, 0.45));
            ctx.fillText(captchaCode[i], -9, 9);
            ctx.restore();
        }
        for (i = 0; i < 4; i++) {
            ctx.strokeStyle = 'rgba(70,74,75,' + rand(0.35, 0.7) + ')';
            ctx.lineWidth = rand(1, 2);
            ctx.beginPath();
            ctx.moveTo(rand(0, w * 0.3), rand(0, h));
            ctx.bezierCurveTo(rand(0, w), rand(0, h), rand(0, w), rand(0, h), rand(w * 0.7, w), rand(0, h));
            ctx.stroke();
        }
        captchaInput.value = '';
    }

    function loadJsPdf() {
        if (window.jspdf) return Promise.resolve(window.jspdf);
        if (!jsPdfPromise) {
            jsPdfPromise = new Promise(function (resolve, reject) {
                var s = document.createElement('script');
                s.src = SITE.base + 'assets/vendor/jspdf.umd.min.js';
                s.onload = function () { resolve(window.jspdf); };
                s.onerror = function () { jsPdfPromise = null; reject(new Error('PDF library failed to load')); };
                document.head.appendChild(s);
            });
        }
        return jsPdfPromise;
    }

    function showError(msg) { errorBox.textContent = msg; }

    function openDialog(e) {
        if (e) e.preventDefault();
        showError('');
        loadJsPdf().catch(function () {});
        if (verified) {
            form.hidden = true;
            success.hidden = false;
            prepareCv().then(function () {}, function () {
                showError(SITE.t('Could not generate the PDF. Please try again.', 'Impossible de générer le PDF. Veuillez réessayer.'));
            });
        } else {
            form.hidden = false;
            success.hidden = true;
            drawCaptcha();
            openedAt = Date.now();
        }
        dialog.showModal();
        var first = dialog.querySelector(form.hidden ? '#cv-open' : '#cv-name');
        if (first) first.focus();
    }

    function closeDialog() { dialog.close(); }

    function sendRequest(data) {
        if (!WEB3FORMS_KEY) {
            console.warn('[CV] WEB3FORMS_KEY is not set; request not emailed.');
            return Promise.resolve();
        }
        return fetch('https://api.web3forms.com/submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({
                access_key: WEB3FORMS_KEY,
                subject: 'CV request from ' + data.name + ' (' + data.organization + ')' + (SITE.lang === 'fr' ? ' [FR]' : ''),
                from_name: 'pavodi-nm.github.io',
                replyto: data.email,
                name: data.name,
                email: data.email,
                organization: data.organization,
                reason: data.reason,
                details: data.details || '-',
                language: SITE.lang
            })
        }).then(function (r) {
            if (!r.ok) throw new Error('send failed');
        });
    }

    function prepareCv() {
        return loadJsPdf().then(function (lib) {
            var blob = buildCv(lib.jsPDF);
            if (blobUrl) URL.revokeObjectURL(blobUrl);
            blobUrl = URL.createObjectURL(blob);
            openLink.href = blobUrl;
            downloadLink.href = blobUrl;
        });
    }

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        showError('');
        var fd = new FormData(form);
        var data = {
            name: (fd.get('name') || '').trim(),
            email: (fd.get('email') || '').trim(),
            organization: (fd.get('organization') || '').trim(),
            reason: fd.get('reason') || '',
            details: (fd.get('details') || '').trim()
        };

        if (fd.get('website')) return; // honeypot filled: silently ignore bots
        if (!data.name || !data.organization || !data.reason) {
            showError(SITE.t('Please fill in your name, organization and reason.', 'Veuillez indiquer votre nom, votre organisation et le motif.'));
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) {
            showError(SITE.t('Please enter a valid email address.', 'Veuillez saisir une adresse e-mail valide.'));
            document.getElementById('cv-email').focus();
            return;
        }
        if (Date.now() - openedAt < MIN_FILL_MS) {
            showError(SITE.t('That was very fast. Please check the form and try again.', 'C\'était très rapide. Vérifiez le formulaire et réessayez.'));
            return;
        }
        if ((fd.get('captcha') || '').trim().toUpperCase() !== captchaCode) {
            showError(SITE.t('The characters did not match. Here is a new code.', 'Les caractères ne correspondent pas. Voici un nouveau code.'));
            drawCaptcha();
            captchaInput.focus();
            return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = SITE.t('Generating...', 'Génération...');
        sendRequest(data).catch(function () {
            console.warn('[CV] Request could not be emailed.');
        }).then(prepareCv).then(function () {
            verified = true;
            form.reset();
            form.hidden = true;
            success.hidden = false;
            openLink.focus();
        }, function () {
            showError(SITE.t('Could not generate the PDF. Please try again.', 'Impossible de générer le PDF. Veuillez réessayer.'));
        }).then(function () {
            submitBtn.disabled = false;
            submitBtn.textContent = SITE.t('Verify and generate CV', 'Vérifier et générer le CV');
        });
    });

    document.getElementById('cv-captcha-new').addEventListener('click', drawCaptcha);
    document.querySelectorAll('[data-cv-request]').forEach(function (a) {
        a.addEventListener('click', openDialog);
    });
    dialog.querySelectorAll('[data-cv-close]').forEach(function (b) {
        b.addEventListener('click', closeDialog);
    });
    dialog.addEventListener('click', function (e) { if (e.target === dialog) closeDialog(); });

    // ----------------------------------------------------------------------
    // CV content. Edit here to update the generated PDF.
    // ----------------------------------------------------------------------
    var CV_EN = {
        name: 'Pavodi N. Maniamfu, Ph.D.',
        headline: 'Machine Learning Researcher | Computer Vision Engineer',
        contact: [
            'Japan',
            'pavodi-nm.github.io',
            'github.com/pavodi-NM',
            'linkedin.com/in/pavodi-ndoyi-maniamfu',
            'alphaxiv.org/@pavodi-maniamfu',
            'Google Scholar: scholar.google.com/citations?user=yaWNIeUAAAAJ'
        ],
        summary: 'Machine learning researcher working on physics-informed neural networks, training-free few-shot adaptation of vision-language models, and computer vision for robotic perception. Ph.D. in Computer Science, University of Tsukuba (2026).',
        research: [
            'Scientific machine learning: recurrent architectures that incorporate physical equations to model nonlinear dynamical systems, time-dependent PDEs and epidemic forecasting.',
            'Efficient adaptation of foundation models: features from multiple layers of vision-language models for few-shot classification with the pretrained model frozen.',
            'Computer vision and robotic perception: object detection, segmentation and synthetic data generation, and transfer from simulation to real images.'
        ],
        education: [
            { date: '2022 - Mar 2026', title: 'Ph.D. in Computer Science', org: 'University of Tsukuba, Japan',
              notes: ['Dissertation: Physics-Informed System Modeling using Recurrent Neural Networks.'] },
            { date: '2019 - Dec 2020', title: 'M.Sc. in Technology Convergence', org: 'Handong Global University, South Korea', notes: [] },
            { date: '2013 - 2018', title: 'B.Sc. in Information System Design', org: 'University of Kinshasa, DR Congo', notes: [] }
        ],
        experience: [
            { date: 'Fall 2026', title: 'Adjunct Assistant Professor', org: 'Temple University, Japan Campus',
              notes: ['CIS 1051 - Python programming.', 'Data Structures and Algorithms in Java.'] },
            { date: 'From Oct 2024', title: 'Computer Vision Engineer (part-time)', org: 'FingerVision Inc., Tokyo, Japan',
              notes: ['Developed data pipelines, including internal data collection systems and custom annotation tools.',
                      'Trained and evaluated models for object detection, segmentation and instance segmentation.',
                      'Studied state-of-the-art computer vision methods for industrial robotics.'] },
            { date: 'Jul - Sep 2024', title: 'Data Scientist / Machine Learning Engineer Intern', org: 'Xen.AI, USA',
              notes: ['Developed and reviewed code to improve company solutions.',
                      'Contributed to research and development of AI products.'] },
            { date: 'From Sep 2018', title: 'Teaching Assistant', org: 'University of Kinshasa, DR Congo',
              notes: ['Assisted in courses on machine learning, web development and programming practice.',
                      'Supported students with practical assignments in the computer laboratory.'] }
        ],
        publications: [
            'LE-GDA: Layer Ensemble Gaussian Discriminant Analysis for Training-Free Few-shot CLIP Adaptation. WACV 2027 (accepted).',
            'Physics-Informed Antisymmetric Recurrent Neural Networks with Initializer Network for Solving Nonlinear Time-dependent PDEs. IEICE Transactions, 2025.',
            'Physics-Informed Antisymmetric Recurrent Neural Networks for Solving Nonlinear Partial Differential Equations. ICONIP 2024.',
            'Efficient band reduction for hyperspectral imaging with dependency-based segmented principal component analysis. International Journal of Remote Sensing, 2024.',
            'LSTM-based Forecasting using Policy Stringency and Time-varying parameters of the SIR model for COVID-19. IEEE CSPA 2023.'
        ],
        projects: [
            'SAM Annotator: image annotation tool built on the Segment Anything Model (github.com/pavodi-NM/sam_annotator).',
            'Synthetic data for robotic perception: RGB images, depth maps and segmentation masks from simulation.',
            'E-Zando: Django e-commerce web application (github.com/pavodi-NM/E-zando).'
        ],
        skills: [
            ['Machine learning', 'PyTorch, scikit-learn, NumPy, SciPy'],
            ['Computer vision', 'OpenCV, SAM, object detection, segmentation, RGB-D processing'],
            ['Simulation', 'Blender, PyBullet'],
            ['Programming', 'Python, Java, JavaScript'],
            ['Infrastructure', 'Git, Linux, Docker, AWS'],
            ['Web development', 'Django, React, Node.js, SQL and NoSQL databases'],
            ['Languages', 'French, English, Spanish, Lingala, Kikongo, Japanese (basic)']
        ],
        labels: {
            profile: 'Profile', research: 'Research interests', education: 'Education',
            experience: 'Experience', publications: 'Publications', projects: 'Selected projects',
            skills: 'Technical skills', footer: 'Pavodi N. Maniamfu - CV - updated December 2026'
        }
    };

    var CV_FR = {
        name: CV_EN.name,
        headline: 'Chercheur en apprentissage automatique | Ingénieur en vision par ordinateur',
        contact: ['Japon'].concat(CV_EN.contact.slice(1)),
        summary: 'Chercheur en apprentissage automatique travaillant sur les réseaux de neurones informés par la physique, l\'adaptation few-shot sans entraînement des modèles vision-langage et la vision par ordinateur pour la perception robotique. Ph.D. en informatique, Université de Tsukuba (2026).',
        research: [
            'Apprentissage automatique scientifique : architectures récurrentes intégrant des équations physiques pour modéliser des systèmes dynamiques non linéaires, des EDP dépendant du temps et la prévision épidémiologique.',
            'Adaptation efficace des modèles de fondation : caractéristiques issues de plusieurs couches de modèles vision-langage pour la classification few-shot, le modèle pré-entraîné restant figé.',
            'Vision par ordinateur et perception robotique : détection d\'objets, segmentation, génération de données synthétiques et transfert de la simulation vers des images réelles.'
        ],
        education: [
            { date: '2022 - mars 2026', title: 'Ph.D. en informatique (Computer Science)', org: 'Université de Tsukuba, Japon',
              notes: ['Thèse : Physics-Informed System Modeling using Recurrent Neural Networks.'] },
            { date: '2019 - déc. 2020', title: 'M.Sc. en convergence technologique (Technology Convergence)', org: 'Handong Global University, Corée du Sud', notes: [] },
            { date: '2013 - 2018', title: 'Licence (B.Sc.) en conception des systèmes d\'information', org: 'Université de Kinshasa, RD Congo', notes: [] }
        ],
        experience: [
            { date: 'Automne 2026', title: 'Professeur assistant adjoint (Adjunct Assistant Professor)', org: 'Temple University, Japan Campus',
              notes: ['CIS 1051 - Programmation en Python.', 'Structures de données et algorithmes en Java.'] },
            { date: 'Depuis oct. 2024', title: 'Ingénieur en vision par ordinateur (temps partiel)', org: 'FingerVision Inc., Tokyo, Japon',
              notes: ['Développement de chaînes de traitement de données, dont des systèmes internes de collecte et des outils d\'annotation sur mesure.',
                      'Entraînement et évaluation de modèles de détection d\'objets, de segmentation et de segmentation d\'instances.',
                      'Veille sur les méthodes de vision par ordinateur de pointe pour la robotique industrielle.'] },
            { date: 'juil. - sept. 2024', title: 'Stagiaire Data Scientist / Ingénieur en apprentissage automatique', org: 'Xen.AI, États-Unis',
              notes: ['Développement et revue de code pour améliorer les solutions de l\'entreprise.',
                      'Contribution à la recherche et au développement de produits d\'IA.'] },
            { date: 'Depuis sept. 2018', title: 'Assistant d\'enseignement', org: 'Université de Kinshasa, RD Congo',
              notes: ['Assistance aux cours d\'apprentissage automatique, de développement web et de pratique de la programmation.',
                      'Encadrement des travaux pratiques des étudiants en laboratoire informatique.'] }
        ],
        publications: CV_EN.publications.map(function (p) { return p.replace('(accepted)', '(accepté)'); }),
        projects: [
            'SAM Annotator : outil d\'annotation d\'images fondé sur le Segment Anything Model (github.com/pavodi-NM/sam_annotator).',
            'Données synthétiques pour la perception robotique : images RVB, cartes de profondeur et masques de segmentation issus de la simulation.',
            'E-Zando : application web de commerce en ligne avec Django (github.com/pavodi-NM/E-zando).'
        ],
        skills: [
            ['Apprentissage auto.', 'PyTorch, scikit-learn, NumPy, SciPy'],
            ['Vision par ordinateur', 'OpenCV, SAM, détection d\'objets, segmentation, traitement RGB-D'],
            ['Simulation', 'Blender, PyBullet'],
            ['Programmation', 'Python, Java, JavaScript'],
            ['Infrastructure', 'Git, Linux, Docker, AWS'],
            ['Développement web', 'Django, React, Node.js, bases de données SQL et NoSQL'],
            ['Langues', 'français, anglais, espagnol, lingala, kikongo, japonais (notions)']
        ],
        labels: {
            profile: 'Profil', research: 'Intérêts de recherche', education: 'Formation',
            experience: 'Expérience', publications: 'Publications', projects: 'Projets choisis',
            skills: 'Compétences techniques', footer: 'Pavodi N. Maniamfu - CV - mis à jour en décembre 2026'
        }
    };

    var CV = SITE.lang === 'fr' ? CV_FR : CV_EN;

    function buildCv(JsPDF) {
        var doc = new JsPDF({ unit: 'mm', format: 'a4' });
        var M = 18, W = 210 - 2 * M, PAGE_H = 297, y = M;
        var NAVY = [20, 53, 101], INK = [24, 36, 38], GRAY = [90, 96, 98];

        function ensure(h) { if (y + h > PAGE_H - M) { doc.addPage(); y = M; } }
        function text(str, x, size, style, color, width) {
            doc.setFont('helvetica', style || 'normal');
            doc.setFontSize(size);
            doc.setTextColor.apply(doc, color || INK);
            var lines = doc.splitTextToSize(str, width || W - (x - M));
            var lh = size * 0.42;
            lines.forEach(function (ln) { ensure(lh); doc.text(ln, x, y); y += lh; });
        }
        function heading(str) {
            ensure(24); // keep a heading together with its first lines
            y += 4;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(11.5);
            doc.setTextColor.apply(doc, NAVY);
            doc.text(str.toUpperCase(), M, y);
            y += 1.6;
            doc.setDrawColor.apply(doc, NAVY);
            doc.setLineWidth(0.4);
            doc.line(M, y, M + W, y);
            y += 5;
        }
        function bullet(str, x) {
            ensure(5);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(10);
            doc.setTextColor.apply(doc, INK);
            doc.text('-', x, y);
            text(str, x + 4, 10, 'normal', INK, W - (x + 4 - M));
            y += 0.6;
        }
        function entry(e) {
            ensure(12);
            var top = y;
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(9.5);
            doc.setTextColor.apply(doc, GRAY);
            doc.text(e.date, M, top);
            text(e.title, M + 34, 10.5, 'bold', INK, W - 34);
            text(e.org, M + 34, 10, 'italic', GRAY, W - 34);
            y += 0.5;
            e.notes.forEach(function (n) { bullet(n, M + 34); });
            y += 2;
        }

        // Header
        text(CV.name, M, 20, 'bold', NAVY);
        y += 1;
        text(CV.headline, M, 11, 'bold', INK);
        y += 0.5;
        text(CV.contact.join('  |  '), M, 9, 'normal', GRAY);

        heading(CV.labels.profile);
        text(CV.summary, M, 10);

        heading(CV.labels.research);
        CV.research.forEach(function (r) { bullet(r, M); });

        heading(CV.labels.education);
        CV.education.forEach(entry);

        heading(CV.labels.experience);
        CV.experience.forEach(entry);

        heading(CV.labels.publications);
        CV.publications.forEach(function (p, i) {
            ensure(5);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(10);
            doc.setTextColor.apply(doc, GRAY);
            doc.text('[' + (i + 1) + ']', M, y);
            text(p, M + 8, 10, 'normal', INK, W - 8);
            y += 1;
        });

        heading(CV.labels.projects);
        CV.projects.forEach(function (p) { bullet(p, M); });

        heading(CV.labels.skills);
        CV.skills.forEach(function (s) {
            ensure(5);
            var top = y;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(10);
            doc.setTextColor.apply(doc, INK);
            doc.text(s[0], M, top);
            text(s[1], M + 42, 10, 'normal', INK, W - 42);
            y += 0.8;
        });

        // Footer on every page
        var n = doc.getNumberOfPages();
        for (var i = 1; i <= n; i++) {
            doc.setPage(i);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8);
            doc.setTextColor.apply(doc, GRAY);
            doc.text(CV.labels.footer, M, PAGE_H - 10);
            doc.text(i + ' / ' + n, M + W, PAGE_H - 10, { align: 'right' });
        }

        doc.setProperties({ title: 'Pavodi N. Maniamfu - CV', author: 'Pavodi N. Maniamfu', subject: 'Curriculum Vitae', language: SITE.lang });
        return doc.output('blob');
    }
})();

// ==========================================================================
// Interactive terminal: optional keyboard navigation with shell-like commands.
// Every destination is also reachable with ordinary links.
// ==========================================================================
(function () {
    'use strict';

    var term = document.getElementById('term');
    var out = document.getElementById('term-out');
    var form = document.getElementById('term-form');
    var input = document.getElementById('term-input');
    var ps1 = document.getElementById('term-ps1');
    if (!term || !out || !form || !input) return;
    term.hidden = false;

    var HOST = 'pavodi@tsukuba';
    var DIRS = {
        news: 'news', about: 'about', research: 'research', publications: 'publications',
        teaching: 'teaching', projects: 'projects', cv: 'cv', skills: 'skills', contact: 'contact'
    };
    // French aliases (accepted by cd but not listed by ls)
    var ALIASES = {
        actualites: 'news', apropos: 'about', recherche: 'research', enseignement: 'teaching',
        projets: 'projects', competences: 'skills'
    };
    var FILES = ['about.txt', 'request_cv.sh', 'README'];
    var LINKS = {
        github: 'https://github.com/pavodi-NM',
        scholar: 'https://scholar.google.com/citations?user=yaWNIeUAAAAJ&hl=en',
        linkedin: 'https://www.linkedin.com/in/pavodi-ndoyi-maniamfu',
        alphaxiv: 'https://www.alphaxiv.org/@pavodi-maniamfu',
        sam: SITE.base + 'sam_annotator/'
    };
    var HELP = [
        ['help', SITE.t('show this list', 'afficher cette liste')],
        ['ls [dir]', SITE.t('list sections, or what a section contains', 'lister les sections, ou le contenu d\'une section')],
        ['cd <dir>', SITE.t('jump to a section (cd ~ to come back)', 'aller à une section (cd ~ pour revenir)')],
        ['cat <file>', SITE.t('print a file, e.g. cat about.txt', 'afficher un fichier, par ex. cat about.txt')],
        ['open <site>', SITE.t('github, scholar, linkedin, alphaxiv or sam', 'github, scholar, linkedin, alphaxiv ou sam')],
        ['cv', SITE.t('request my CV (also ./request_cv.sh)', 'demander mon CV (ou ./request_cv.sh)')],
        ['theme [light|dark]', SITE.t('switch colours', 'changer les couleurs')],
        ['lang [en|fr]', SITE.t('switch language', 'changer de langue')],
        ['whoami, pwd, date, fortune, history, clear', '']
    ];

    var cwd = '~';
    var cmdHistory = [];
    var hIndex = 0;

    // ---------- output helpers ----------
    function line(parts, cls) {
        var div = document.createElement('div');
        if (cls) div.className = cls;
        (Array.isArray(parts) ? parts : [parts]).forEach(function (p) {
            if (typeof p === 'string') div.appendChild(document.createTextNode(p));
            else div.appendChild(p);
        });
        out.appendChild(div);
        out.scrollTop = out.scrollHeight;
    }
    function span(text, cls) {
        var s = document.createElement('span');
        s.className = cls;
        s.textContent = text;
        return s;
    }
    function link(text, href) {
        var a = document.createElement('a');
        a.href = href;
        a.textContent = text;
        if (/^https?:/.test(href)) { a.target = '_blank'; a.rel = 'noopener'; }
        return a;
    }
    function err(msg) { line(msg, 't-err'); }
    function prompt() { return HOST + ':' + cwd + '$'; }
    function setCwd(dir) {
        cwd = dir ? '~/' + dir : '~';
        ps1.textContent = prompt();
    }
    function pad(str, n) { while (str.length < n) str += ' '; return str; }

    // ---------- helpers on the page ----------
    function sectionItems(id) {
        var sec = document.getElementById(id);
        if (!sec) return [];
        var nodes = sec.querySelectorAll('.file-name, .pub h3, .pub-title, .news li > span, .window-body h3:not(.sub), dt');
        var seen = {}, items = [];
        nodes.forEach(function (n) {
            var t = n.textContent.replace(/\s+/g, ' ').trim();
            if (t && !seen[t]) { seen[t] = 1; items.push(t); }
        });
        return items;
    }
    function goTo(id) {
        var sec = document.getElementById(id);
        if (!sec) return false;
        var heading = sec.querySelector('h2') || sec;
        heading.setAttribute('tabindex', '-1');
        sec.scrollIntoView({ block: 'start' });
        heading.focus({ preventScroll: true });
        if (window.history.replaceState) window.history.replaceState(null, '', '#' + id);
        return true;
    }
    function normDir(arg) {
        var d = (arg || '').replace(/^~\/?/, '').replace(/^\.\//, '').replace(/\/+$/, '').toLowerCase();
        d = d.normalize ? d.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : d; // é -> e
        return ALIASES[d] || d;
    }

    // ---------- commands ----------
    var COMMANDS = {
        help: function () {
            line(SITE.t('Available commands:', 'Commandes disponibles :'), 't-dim');
            HELP.forEach(function (h) { line([span(pad(h[0], 20), 't-ok'), h[1]]); });
            line(SITE.t('Tip: Tab completes, Up/Down recalls history.', 'Astuce : Tab complète, Haut/Bas rappelle l\'historique.'), 't-dim');
        },
        ls: function (args) {
            var d = normDir(args[0]);
            if (!d || d === '.' ) {
                var parts = [];
                Object.keys(DIRS).forEach(function (k) { parts.push(span(k + '/', 't-dir'), '  '); });
                FILES.forEach(function (f) { parts.push(f + '  '); });
                line(parts);
                return;
            }
            if (!DIRS[d]) return err('ls: ' + SITE.t('cannot access', 'impossible d\'accéder à') + ' \'' + args[0] + '\': ' + SITE.t('No such file or directory', 'Aucun fichier ou dossier de ce type'));
            var items = sectionItems(DIRS[d]);
            if (!items.length) return line(SITE.t('(empty)', '(vide)'), 't-dim');
            items.forEach(function (t) { line('- ' + t, 't-item'); });
        },
        cd: function (args) {
            var d = normDir(args[0]);
            if (!d || d === '~' || d === '..' || d === '/') {
                setCwd('');
                window.scrollTo(0, 0);
                if (window.history.replaceState) window.history.replaceState(null, '', location.pathname + location.search);
                return;
            }
            if (!DIRS[d]) return err('cd: ' + args[0] + ': ' + SITE.t('No such file or directory', 'Aucun fichier ou dossier de ce type'));
            setCwd(d);
            goTo(DIRS[d]);
            line([SITE.t('Jumped to ~/', 'Section ~/') + d + SITE.t('. Type ', '. Tapez '), span('cd ~', 't-ok'), SITE.t(' here to come back.', ' ici pour revenir.')], 't-dim');
        },
        pwd: function () { line('/home/pavodi' + cwd.replace(/^~/, '')); },
        cat: function (args) {
            var f = (args[0] || '').replace(/^\.\//, '');
            if (!f) return err('cat: ' + SITE.t('missing file operand', 'opérande de fichier manquant'));
            if (f === 'about.txt') {
                document.querySelectorAll('#about .window-body p').forEach(function (p) {
                    line(p.textContent.replace(/\s+/g, ' ').trim());
                    line('');
                });
                return;
            }
            if (f === 'README') return COMMANDS.help();
            if (f === 'request_cv.sh') return line('#!/bin/sh\n# ' + SITE.t('Asks who you are, checks you are human, then builds my CV as a PDF.', 'Demande qui vous êtes, vérifie que vous êtes humain, puis génère mon CV en PDF.') + '\nexec cv', 't-dim');
            if (DIRS[normDir(f)]) return err('cat: ' + f + ': ' + SITE.t('Is a directory (try: ls ', 'Est un dossier (essayez : ls ') + normDir(f) + ')');
            err('cat: ' + f + ': ' + SITE.t('No such file or directory', 'Aucun fichier ou dossier de ce type'));
        },
        open: function (args) {
            var k = (args[0] || '').toLowerCase();
            if (!LINKS[k]) return err('open: ' + SITE.t('choose one of: ', 'choisissez parmi : ') + Object.keys(LINKS).join(', '));
            line([SITE.t('Opening ', 'Ouverture de '), link(LINKS[k], LINKS[k])], 't-dim');
            window.open(LINKS[k], '_blank', 'noopener');
        },
        cv: function () {
            var trigger = document.querySelector('[data-cv-request]');
            if (trigger) { line(SITE.t('Starting CV request...', 'Ouverture de la demande de CV...'), 't-dim'); trigger.click(); }
        },
        './request_cv.sh': function () { COMMANDS.cv(); },
        theme: function (args) {
            var want = (args[0] || '').toLowerCase();
            var cur = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
            if (!want) want = cur === 'light' ? 'dark' : 'light';
            if (want !== 'light' && want !== 'dark') return err('theme: ' + SITE.t('use light or dark', 'utilisez light ou dark'));
            if (want !== cur) document.getElementById('theme-switch').click();
            line(SITE.t('Theme: ', 'Thème : ') + want, 't-ok');
        },
        whoami: function () {
            line(SITE.t('Pavodi N. Maniamfu, Ph.D. - Machine Learning Researcher, Computer Vision Engineer',
                        'Pavodi N. Maniamfu, Ph.D. - Chercheur en apprentissage automatique, ingénieur en vision par ordinateur'));
        },
        lang: function (args) {
            var want = (args[0] || '').toLowerCase();
            if (!want) want = SITE.lang === 'fr' ? 'en' : 'fr';
            if (want !== 'en' && want !== 'fr') return err('lang: ' + SITE.t('use en or fr', 'utilisez en ou fr'));
            if (want === SITE.lang) return line(SITE.t('Already in English.', 'Déjà en français.'), 't-dim');
            line(want === 'fr' ? 'Passage au français...' : 'Switching to English...', 't-ok');
            location.href = SITE.base + (want === 'fr' ? 'fr/' : '');
        },
        date: function () { line(new Date().toLocaleString(SITE.lang === 'fr' ? 'fr-FR' : 'en-GB', { dateStyle: 'full', timeStyle: 'long' })); },
        fortune: function () { line(SITE.t('"Singularity is a point where God divides by zero."', '« La singularité est un point où Dieu divise par zéro. »')); },
        echo: function (args) { line(args.join(' ')); },
        history: function () {
            cmdHistory.forEach(function (h, i) { line(pad(String(i + 1), 5) + h); });
        },
        clear: function () { out.textContent = ''; },
        uname: function (args) {
            line(args[0] === '-a' ? 'Linux tsukuba 2.2.14 #1 Tue Dec 15 1998 i686 unknown' : 'Linux');
        },
        man: function (args) {
            if (!args[0]) return err(SITE.t('What manual page do you want?', 'Quelle page de manuel voulez-vous ?'));
            COMMANDS.help();
        },
        sudo: function () { err(SITE.t('pavodi is not in the sudoers file. This incident will be reported.', 'pavodi n\'est pas dans le fichier sudoers. Cet incident sera signalé.')); },
        rm: function () { err('rm: ' + SITE.t('Permission denied. Nice try.', 'Permission refusée. Bien essayé.')); },
        exit: function () { line(SITE.t('logout? This is a website. Scroll down instead.', 'logout ? C\'est un site web. Faites plutôt défiler la page.'), 't-dim'); },
        vim: function () { line(SITE.t('To exit vim, close the browser. Just kidding: there is no vim here.', 'Pour quitter vim, fermez le navigateur. Je plaisante : il n\'y a pas de vim ici.'), 't-dim'); },
        emacs: function () { COMMANDS.vim(); }
    };
    COMMANDS.dir = COMMANDS.ls;
    COMMANDS.ll = COMMANDS.ls;

    function run(raw) {
        var cmdline = raw.trim();
        line([span(prompt(), 'prompt-user'), ' ' + cmdline], 't-cmd');
        if (!cmdline) return;
        cmdHistory.push(cmdline);
        hIndex = cmdHistory.length;
        var argv = cmdline.split(/\s+/);
        var name = argv[0].toLowerCase();
        var fn = COMMANDS[name];
        if (!fn && DIRS[normDir(name)]) { fn = COMMANDS.cd; argv = ['cd', name]; } // bare dir name
        if (!fn) return err(argv[0] + ': ' + SITE.t('command not found. Type help for a list.', 'commande introuvable. Tapez help pour la liste.'));
        fn(argv.slice(1));
    }

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        var v = input.value;
        input.value = '';
        run(v);
    });

    // History and Tab completion
    input.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowUp') {
            if (hIndex > 0) { hIndex--; input.value = cmdHistory[hIndex]; }
            e.preventDefault();
        } else if (e.key === 'ArrowDown') {
            if (hIndex < cmdHistory.length - 1) { hIndex++; input.value = cmdHistory[hIndex]; }
            else { hIndex = cmdHistory.length; input.value = ''; }
            e.preventDefault();
        } else if (e.key === 'l' && e.ctrlKey) {
            out.textContent = '';
            e.preventDefault();
        } else if (e.key === 'Tab' && input.value.trim()) {
            var parts = input.value.split(/\s+/);
            var last = parts[parts.length - 1].toLowerCase();
            var pool = parts.length === 1 ? Object.keys(COMMANDS)
                : parts[0] === 'open' ? Object.keys(LINKS)
                : parts[0] === 'lang' ? ['en', 'fr']
                : Object.keys(DIRS).concat(FILES);
            var matches = pool.filter(function (c) { return c.indexOf(last) === 0; });
            if (matches.length === 1) {
                parts[parts.length - 1] = matches[0];
                input.value = parts.join(' ') + (parts.length === 1 ? ' ' : '');
                e.preventDefault();
            } else if (matches.length > 1) {
                line(matches.join('  '), 't-dim');
                e.preventDefault();
            }
            // no match: let Tab move focus as usual
        }
    });
})();
