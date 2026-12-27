(function () {
    'use strict';

    var MAX_RECENT = 3;
    var RECENT_KEY = 'ta-custom-search:recent';
    var SHORTCUTS_KEY = 'ta-custom-search:shortcuts';

    function $(id) {
        return document.getElementById(id);
    }

    // Saved in this browser only. The page still works if storage is blocked.
    function load(key) {
        try {
            var value = JSON.parse(localStorage.getItem(key));
            return Array.isArray(value) ? value : null;
        } catch (error) {
            return null;
        }
    }

    // Returns false if the browser refused to save
    function save(key, value) {
        try {
            if (value === null) {
                localStorage.removeItem(key);
            } else {
                localStorage.setItem(key, JSON.stringify(value));
            }
            return true;
        } catch (error) {
            return false;
        }
    }

    /* ---------- Search ---------- */

    var form = $('search-form');
    var input = $('search-input');
    var sources = Array.from($('sources').querySelectorAll('input'));
    var recent = [];

    function currentSource() {
        return sources.find(function (source) { return source.checked; }) || sources[0];
    }

    function applySource() {
        var source = currentSource();
        var label = 'Search ' + source.parentElement.textContent.trim();

        form.action = source.value;
        input.name = source.dataset.param;
        input.placeholder = label;
        form.querySelector('label').textContent = label;
        form.querySelector('button').setAttribute('aria-label', label);
        form.querySelector('.ring').style.transform = 'rotate(' + (180 + sources.indexOf(source) * 90) + 'deg)';
        renderRecent();
    }

    function loadRecent() {
        recent = (load(RECENT_KEY) || []).filter(function (term) {
            return typeof term === 'string' && term.trim();
        }).slice(0, MAX_RECENT);
    }

    function addRecent(term) {
        loadRecent();
        recent = [term].concat(recent.filter(function (other) {
            return other.toLowerCase() !== term.toLowerCase();
        })).slice(0, MAX_RECENT);
        save(RECENT_KEY, recent);
        renderRecent();
    }

    function renderRecent() {
        var source = currentSource();

        $('recent').hidden = recent.length === 0;
        $('recent-list').replaceChildren.apply($('recent-list'), recent.map(function (term) {
            var link = document.createElement('a');
            link.href = source.value + '?' + source.dataset.param + '=' + encodeURIComponent(term);
            link.textContent = term;
            link.title = term;
            return link;
        }));
    }

    sources.forEach(function (source) {
        source.addEventListener('change', applySource);
    });

    // After picking a source by mouse or touch, go back to the search box.
    // Arrow keys also "click" radio buttons, so those have to be told apart.
    var usedPointer = false;
    $('sources').addEventListener('pointerdown', function () { usedPointer = true; });
    $('sources').addEventListener('click', function (event) {
        if (usedPointer && event.target.matches('input')) {
            usedPointer = false;
            setTimeout(function () { input.focus(); });
        }
    });

    // The sources sit outside the form, so Enter has to be passed on
    $('sources').addEventListener('keydown', function (event) {
        usedPointer = false;
        if (event.key === 'Enter') {
            event.preventDefault();
            form.querySelector('button').click();
        }
    });

    form.addEventListener('submit', function (event) {
        var term = input.value.trim();
        if (!term) {
            event.preventDefault();
            input.focus();
            return;
        }
        addRecent(term);
    });

    $('recent-clear').addEventListener('click', function () {
        recent = [];
        save(RECENT_KEY, null);
        renderRecent();
        input.focus();
    });

    document.addEventListener('keydown', function (event) {
        var typing = event.target.matches && event.target.matches('input:not([type="radio"]), textarea');
        if (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
            event.preventDefault();
            input.focus();
        }
    });

    /* ---------- Shortcuts ---------- */

    var ICONS = {
        left: 'M10 3L5 8l5 5',
        right: 'M6 3l5 5-5 5',
        remove: 'M4 4l8 8M12 4l-8 8'
    };

    var list = $('shortcut-list');
    var toggle = $('shortcut-toggle');
    var editor = $('shortcut-form');
    var nameInput = $('shortcut-name');
    var urlInput = $('shortcut-url');
    var editing = false;

    // The defaults are the links written in the HTML
    var defaults = Array.from(list.querySelectorAll('a')).map(function (link) {
        return { name: link.textContent, url: link.href };
    });
    var shortcuts = defaults;

    // Returns a full http(s) address, or null if the text isn't one
    function cleanUrl(text) {
        text = text.trim();
        if (!text) return null;
        var hasScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(text);
        if (!hasScheme) text = 'https://' + text;
        try {
            var url = new URL(text);
            var isWeb = url.protocol === 'https:' || url.protocol === 'http:';
            // Without http(s):// a single word is probably a typo, not a device like http://nas
            var hasHost = hasScheme || url.hostname.includes('.') || url.hostname === 'localhost';
            return isWeb && hasHost && !url.username ? url.href : null;
        } catch (error) {
            return null;
        }
    }

    function loadShortcuts() {
        var saved = load(SHORTCUTS_KEY);
        shortcuts = saved ? saved.filter(function (item) {
            return item && typeof item.name === 'string' && typeof item.url === 'string' && cleanUrl(item.url);
        }) : defaults;
    }

    function setShortcuts(next, message) {
        shortcuts = next;
        var saved = save(SHORTCUTS_KEY, next === defaults ? null : next);
        $('shortcut-message').textContent = saved ? message
            : message + ' Your browser blocked saving, so this only lasts until you leave the page.';
        renderShortcuts();
    }

    function iconButton(action, label, onClick) {
        var button = document.createElement('button');
        button.type = 'button';
        button.dataset.action = action;
        button.setAttribute('aria-label', label);
        button.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="' + ICONS[action] + '"/></svg>';
        button.addEventListener('click', onClick);
        return button;
    }

    function move(index, step) {
        var next = shortcuts.slice();
        var item = next.splice(index, 1)[0];
        next.splice(index + step, 0, item);
        setShortcuts(next, item.name + ' moved.');

        // Keep keyboard focus on the shortcut that moved
        var buttons = list.children[index + step].querySelectorAll('button');
        var same = buttons[step < 0 ? 0 : 1];
        (same.disabled ? buttons[step < 0 ? 1 : 0] : same).focus();
    }

    function remove(index) {
        var item = shortcuts[index];
        setShortcuts(shortcuts.filter(function (_, i) { return i !== index; }), item.name + ' removed.');

        var neighbour = list.children[Math.min(index, shortcuts.length - 1)];
        (neighbour ? neighbour.querySelector('[data-action="remove"]') : nameInput).focus();
    }

    function renderShortcuts() {
        list.classList.toggle('editing', editing);
        list.replaceChildren.apply(list, shortcuts.map(function (item, index) {
            if (!editing) {
                var link = document.createElement('a');
                link.href = item.url;
                link.textContent = item.name;
                return link;
            }

            var row = document.createElement('div');
            var name = document.createElement('span');
            var left = iconButton('left', 'Move ' + item.name + ' left', function () { move(index, -1); });
            var right = iconButton('right', 'Move ' + item.name + ' right', function () { move(index, 1); });
            row.className = 'shortcut-item';
            name.textContent = item.name;
            left.disabled = index === 0;
            right.disabled = index === shortcuts.length - 1;
            row.append(left, name, right, iconButton('remove', 'Remove ' + item.name, function () { remove(index); }));
            return row;
        }));
    }

    toggle.addEventListener('click', function () {
        editing = !editing;
        editor.hidden = !editing;
        toggle.textContent = editing ? 'Done' : 'Edit shortcuts';
        toggle.setAttribute('aria-expanded', String(editing));
        $('shortcut-message').textContent = '';
        renderShortcuts();
    });

    editor.addEventListener('submit', function (event) {
        event.preventDefault();
        var name = nameInput.value.trim();
        var url = cleanUrl(urlInput.value);

        if (!name) {
            $('shortcut-message').textContent = 'Give the shortcut a name.';
            nameInput.focus();
        } else if (!url) {
            $('shortcut-message').textContent = 'Enter a web address, such as trueachievements.com.';
            urlInput.focus();
        } else {
            setShortcuts(shortcuts.concat({ name: name, url: url }), name + ' added.');
            nameInput.value = '';
            urlInput.value = '';
            nameInput.focus();
        }
    });

    $('shortcut-reset').addEventListener('click', function () {
        setShortcuts(defaults, 'Default shortcuts restored.');
    });

    /* ---------- Start ---------- */

    function refresh() {
        loadRecent();
        loadShortcuts();
        applySource();
        renderShortcuts();
    }

    // Pick up changes made in another tab
    window.addEventListener('storage', refresh);
    // Coming back to the page: the browser can restore the chosen source, and a page
    // it kept in memory has missed any changes made in other tabs
    window.addEventListener('pageshow', function (event) {
        if (event.persisted) {
            refresh();
        } else {
            applySource();
        }
    });

    toggle.hidden = false;
    refresh();
})();
