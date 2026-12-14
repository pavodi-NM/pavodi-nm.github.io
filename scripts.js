// Progressive enhancements only: the page is fully usable without JavaScript.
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
        stateLabel.textContent = light ? '(currently light)' : '(currently dark)';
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
    var WEB3FORMS_KEY = '';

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
                s.src = 'assets/vendor/jspdf.umd.min.js';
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
        var verified = false;
        try { verified = sessionStorage.getItem('cv-verified') === '1'; } catch (err) {}
        if (verified) {
            form.hidden = true;
            success.hidden = false;
            prepareCv().then(function () {}, function () {
                showError('Could not generate the PDF. Please try again.');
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
                subject: 'CV request from ' + data.name + ' (' + data.organization + ')',
                from_name: 'pavodi-nm.github.io',
                replyto: data.email,
                name: data.name,
                email: data.email,
                organization: data.organization,
                reason: data.reason,
                details: data.details || '-'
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
            showError('Please fill in your name, organization and reason.');
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) {
            showError('Please enter a valid email address.');
            document.getElementById('cv-email').focus();
            return;
        }
        if (Date.now() - openedAt < MIN_FILL_MS) {
            showError('That was very fast. Please check the form and try again.');
            return;
        }
        if ((fd.get('captcha') || '').trim().toUpperCase() !== captchaCode) {
            showError('The characters did not match. Here is a new code.');
            drawCaptcha();
            captchaInput.focus();
            return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = 'Generating...';
        sendRequest(data).catch(function () {
            console.warn('[CV] Request could not be emailed.');
        }).then(prepareCv).then(function () {
            try { sessionStorage.setItem('cv-verified', '1'); } catch (err) {}
            form.reset();
            form.hidden = true;
            success.hidden = false;
            openLink.focus();
        }, function () {
            showError('Could not generate the PDF. Please try again.');
        }).then(function () {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Verify and generate CV';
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
    var CV = {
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
        ]
    };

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
            ensure(14);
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

        heading('Profile');
        text(CV.summary, M, 10);

        heading('Research interests');
        CV.research.forEach(function (r) { bullet(r, M); });

        heading('Education');
        CV.education.forEach(entry);

        heading('Experience');
        CV.experience.forEach(entry);

        heading('Publications');
        CV.publications.forEach(function (p, i) {
            ensure(5);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(10);
            doc.setTextColor.apply(doc, GRAY);
            doc.text('[' + (i + 1) + ']', M, y);
            text(p, M + 8, 10, 'normal', INK, W - 8);
            y += 1;
        });

        heading('Selected projects');
        CV.projects.forEach(function (p) { bullet(p, M); });

        heading('Technical skills');
        CV.skills.forEach(function (s) {
            ensure(5);
            var top = y;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(10);
            doc.setTextColor.apply(doc, INK);
            doc.text(s[0], M, top);
            text(s[1], M + 38, 10, 'normal', INK, W - 38);
            y += 0.8;
        });

        // Footer on every page
        var n = doc.getNumberOfPages();
        for (var i = 1; i <= n; i++) {
            doc.setPage(i);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8);
            doc.setTextColor.apply(doc, GRAY);
            doc.text('Pavodi N. Maniamfu - CV - updated December 2026', M, PAGE_H - 10);
            doc.text(i + ' / ' + n, M + W, PAGE_H - 10, { align: 'right' });
        }

        doc.setProperties({ title: 'Pavodi N. Maniamfu - CV', author: 'Pavodi N. Maniamfu', subject: 'Curriculum Vitae' });
        return doc.output('blob');
    }
})();
