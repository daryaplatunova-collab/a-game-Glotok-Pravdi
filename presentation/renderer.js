(function (global) {
  'use strict';

  var model = null;
  var actions = null;
  var els = {};
  var ambientAudio = null;
  var isAudioUnlocked = false;
  var transitionPending = false;
  var sceneTransitionLayer = null;

  function $(selector) {
    if (!selector) return null;
    if (selector.charAt(0) === '#') {
      return document.getElementById(selector.substring(1));
    }
    return document.querySelector(selector);
  }

  function $$(selector) {
    return document.querySelectorAll(selector);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function unlockAudio() {
    if (isAudioUnlocked) return;
    isAudioUnlocked = true;
    playAmbient();
  }

  function playSound(name) {
    if (!isAudioUnlocked) return;
    var soundFile = global.AssetsMap.sounds[name];
    if (!soundFile) return;
    var path = 'presentation/assets/sounds/' + soundFile + '.mp3';
    var sound = new Audio(path);
    sound.volume = 0.5;
    sound.play().catch(function () {});
  }

  function playAmbient() {
    if (ambientAudio) {
      ambientAudio.play().catch(function () {});
      return;
    }
    var ambientFile = global.AssetsMap.sounds.ambient;
    if (!ambientFile) return;
    var path = 'presentation/assets/sounds/' + ambientFile + '.mp3';
    ambientAudio = new Audio(path);
    ambientAudio.loop = true;
    ambientAudio.volume = 0.3;
    ambientAudio.play().catch(function () {});
  }

  function stopAmbient() {
    if (ambientAudio) {
      ambientAudio.pause();
    }
  }

  function renderScreen(key) {
    var screenId = global.AssetsMap.screens[key];
    if (!screenId) return;

    Object.keys(global.AssetsMap.screens).forEach(function (k) {
      var id = global.AssetsMap.screens[k];
      var el = document.getElementById(id);
      if (el) el.classList.remove('active');
    });

    var target = document.getElementById(screenId);
    if (target) target.classList.add('active');

    if (key === 'drunk') {
      stopAmbient();
      playSound('drunk');
    } else if (key === 'reveal') {
      stopAmbient();
      playSound('win');
    } else if (key === 'final') {
      stopAmbient();
      playSound('win');
    } else if (isAudioUnlocked) {
      playAmbient();
    }
  }

  function renderGuest(vm) {
    var sceneEl = $('.scene-container');
    if (!sceneEl) return;

    var frames = global.AssetsMap.backgrounds[vm.portraitKey];
    if (!frames || !frames.length) return;
    var frameIndex = Math.max(0, Math.min(frames.length - 1, vm.drinkStage || 0));
    var imgUrl = 'presentation/assets/backgrounds/' + frames[frameIndex];
    var currentUrl = sceneEl.getAttribute('data-scene-url');
    if (currentUrl === imgUrl) return;

    if (sceneTransitionLayer && sceneTransitionLayer.parentNode) {
      sceneTransitionLayer.parentNode.removeChild(sceneTransitionLayer);
      sceneTransitionLayer = null;
    }

    if (!currentUrl) {
      sceneEl.style.backgroundImage = 'url("' + imgUrl + '")';
      sceneEl.setAttribute('data-scene-url', imgUrl);
      return;
    }

    var layer = document.createElement('div');
    layer.className = 'scene-transition-layer';
    layer.style.backgroundImage = 'url("' + imgUrl + '")';
    sceneEl.appendChild(layer);
    sceneTransitionLayer = layer;
    requestAnimationFrame(function () { layer.classList.add('visible'); });
    window.setTimeout(function () {
      if (layer.parentNode === sceneEl) sceneEl.removeChild(layer);
      if (sceneTransitionLayer === layer) sceneTransitionLayer = null;
      sceneEl.style.backgroundImage = 'url("' + imgUrl + '")';
      sceneEl.setAttribute('data-scene-url', imgUrl);
    }, 850);
  }

  function renderBeers(vm) {
    var cupEl = $('.beer-indicator');
    if (!cupEl) return;
    var total = Math.max(1, vm.barTotal || 1);
    var filled = Math.max(0, Math.min(total, vm.barFilled || 0));
    var frame = Math.max(0, Math.min(3, Math.round((filled / total) * 3)));
    var frameUrl = 'url("presentation/assets/beer/beer-' + (frame + 1) + '.webp")';
    if (cupEl.style.backgroundImage !== frameUrl) {
      cupEl.classList.add('frame-changing');
      window.setTimeout(function () {
        cupEl.style.backgroundImage = frameUrl;
        cupEl.classList.remove('frame-changing');
      }, 90);
    }
    cupEl.classList.toggle('empty', frame === 3);
  }

  function renderClues(vm) {
    var cluesContainer = $('#clues-list-modal');
    if (!cluesContainer) return;

    if (vm.clues.length === 0) {
      cluesContainer.innerHTML = '<p style="color:#888;">' + escapeHtml(vm.emptyText) + '</p>';
    } else {
      cluesContainer.innerHTML = vm.clues.map(function (c) {
        return '<div class="clue-item">' + escapeHtml(c) + '</div>';
      }).join('');
    }
  }

  function renderGuestCard(vm) {
    var nameEl = $('#guest-card-name');
    var roleDrinkEl = $('#guest-card-role-drink');
    var stateEl = $('#guest-card-state');
    var legendEl = $('#guest-card-legend');

    if (nameEl) nameEl.textContent = vm.name;
    if (roleDrinkEl) roleDrinkEl.textContent = vm.role + ' ·· ' + vm.drink;
    if (legendEl) legendEl.textContent = '«' + vm.legend + '»';
    
    if (stateEl) {
      stateEl.textContent = vm.state;
      stateEl.className = 'guest-state'; 
      if (vm.state.indexOf('Трезв') !== -1) stateEl.classList.add('state-sober');
      else if (vm.state.indexOf('Подшофе') !== -1) stateEl.classList.add('state-tipsy');
      else if (vm.state.indexOf('ауте') !== -1 || vm.state.indexOf('дрова') !== -1) stateEl.classList.add('state-wasted');
    }
  }

  function renderDialog(vm) {
    var dialogBox = $('#dialogue-box');
    if (!dialogBox) return;

    var msgs = vm.messages;
    var lastBar = null;
    var lastGuest = null;
    var lastSys = null;
    
    for (var i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].who === 'bar' && !lastBar) lastBar = msgs[i];
      if (msgs[i].who === 'guest' && !lastGuest) lastGuest = msgs[i];
      if (msgs[i].who === 'sys' && !lastSys) lastSys = msgs[i];
      if (lastBar && lastGuest && lastSys) break;
    }

    var html = '';
    
    // Показываем системное сообщение (подсказку), если оно есть
    if (lastSys) {
      // Если это самое первое сообщение в игре — заменяем на нужное приветствие
      var state = model.getState();
      if (state.guestIndex === 0 && state.currentRound === 0 && msgs.length <= 1 && lastSys.text.indexOf('Добро пожаловать') !== -1) {
        html += '<div class="dialog-msg dialog-sys">Добро пожаловать на смену, бармен. Готов поболтать и раскрыть тайны наших гостей? Артур за стойкой.</div>';
      } else {
        html += '<div class="dialog-msg dialog-sys">' + escapeHtml(lastSys.text) + '</div>';
      }
    }
    
    if (lastBar) {
      var isCorrect = lastBar.text.indexOf('уверен') !== -1;
      var icon = isCorrect ? '✅' : '❌';
      html += '<div class="dialog-msg dialog-barman">' + icon + ' ' + escapeHtml(lastBar.text) + '</div>';
    }
    
    if (lastGuest) {
      var guestName = model ? model.buildGuestVM().name : 'Гость';
      html += '<div class="dialog-msg dialog-guest"><span class="guest-name">' + escapeHtml(guestName) + ' отвечает:</span> ' + escapeHtml(lastGuest.text) + '</div>';
    }

    // Фолбэк: если вообще нет сообщений (крайний случай)
    if (!lastBar && !lastGuest && !lastSys) {
      html += '<div class="dialog-msg dialog-sys">Добро пожаловать на смену, бармен. Готов поболтать и раскрыть тайны наших гостей? Артур за стойкой.</div>';
    }

    dialogBox.innerHTML = html;
  }

  function renderRound(vm) {
    var qText = $('#question-text');
    var optsGrid = $('#options-grid');

    if (qText) qText.textContent = vm.question;
    if (!optsGrid) return;

    optsGrid.innerHTML = '';
    vm.options.forEach(function (opt, i) {
      var btn = document.createElement('button');
      btn.className = 'option-btn';
      if (opt.selected) btn.classList.add('selected');
      if (opt.disabled) btn.classList.add('disabled');

      btn.textContent = opt.text;

      if (!opt.disabled) {
        btn.addEventListener('click', function () {
          unlockAudio();
          playSound('click');
          var result = actions.onSelectOption(i);
          handleAction(result, true);
        });
      }
      optsGrid.appendChild(btn);
    });
  }

  function setHintButton(vm) {
    var btn = $('#hint-btn');
    if (btn) {
      btn.textContent = 'Подсказка';
      btn.disabled = vm.disabled;
    }
  }

  function renderReveal(vm) {
    var truth = $('#reveal-truth');
    var farewell = $('#reveal-farewell');
    if (truth) truth.textContent = vm.truth;
    if (farewell) farewell.textContent = vm.farewell;
  }

  function renderDrunk(vm) {
    var guestName = $('#drunk-guest-name');
    var reaction = $('#drunk-guest-reaction');
    var storyNum = $('#story-num');
    var storyText = $('#story-text');

    if (guestName) guestName.textContent = vm.guestName;
    if (reaction) reaction.textContent = vm.guestReaction;
    if (storyNum) storyNum.textContent = 'История ' + vm.storyNumber + ' из ' + vm.totalStories;
    if (storyText) storyText.textContent = vm.storyText;
  }

  function renderFinal(vm) {
    var text = $('#final-text');
    if (text) text.textContent = vm.text;
  }

  function renderBar(autoScroll) {
    if (els.revealBtn) els.revealBtn.disabled = false;
    if (els.hintBtn) els.hintBtn.disabled = false;
    
    var guestVM = model.buildGuestVM();
    renderGuestCard(guestVM);
    renderGuest(guestVM);
    renderBeers(model.buildBeersVM());
    renderClues(model.buildCluesVM());
    renderDialog(model.buildDialogVM(autoScroll));
    renderRound(model.buildRoundVM());
    setHintButton(model.buildHintButtonVM());

    var counter = $('#ui-guest-counter');
    if (counter) counter.textContent = 'Гость ' + (model.getState().guestIndex + 1) + ' из 6';
  }

  function handleAction(result, autoScroll) {
    var action = result.action;

    if (['none', 'no_selection', 'invalid', 'hint_updated', 'option_selected',
         'wrong_guess', 'next_round'].indexOf(action) !== -1) {
      renderBar(autoScroll);
    }
    else if (action === 'next_guest' || action === 'restart') {
      transitionPending = false;
      renderScreen('bar');
      renderBar(false);
    }
    else if (action === 'reveal') {
      transitionPending = true;
      if (els.revealBtn) els.revealBtn.disabled = true;
      if (els.hintBtn) els.hintBtn.disabled = true;
      renderBar(false);
      setTimeout(function () {
        renderScreen('reveal');
        renderReveal(model.buildRevealVM());
      }, 1350);
    }
    else if (action === 'drunk') {
      transitionPending = true;
      if (els.revealBtn) els.revealBtn.disabled = true;
      if (els.hintBtn) els.hintBtn.disabled = true;
      setTimeout(function () {
        renderScreen('drunk');
        renderDrunk(model.buildDrunkVM());
      }, 800);
    }
    else if (action === 'final') {
      transitionPending = false;
      renderScreen('final');
      renderFinal(model.buildFinalVM());
    }
  }

  function toggleBook(show) {
    var modal = $('#modal-overlay');
    if (!modal) return;

    if (show) {
      unlockAudio();
      playSound('click');
      renderClues(model.buildCluesVM());
      modal.classList.add('active');
    } else {
      modal.classList.remove('active');
    }
  }

  function init() {
    els = {
      bookBtn: $('.book-button'),
      hintBtn: $('#hint-btn'),
      revealBtn: $('#reveal-btn'),
      modalOverlay: $('#modal-overlay'),
      closeModalBtn: $('#close-modal-btn')
    };

    if (els.bookBtn) els.bookBtn.addEventListener('click', function () { toggleBook(true); });
    if (els.closeModalBtn) els.closeModalBtn.addEventListener('click', function () { toggleBook(false); });
    if (els.modalOverlay) els.modalOverlay.addEventListener('click', function (e) {
      if (e.target === els.modalOverlay) toggleBook(false);
    });

    if (els.hintBtn) els.hintBtn.addEventListener('click', function () {
      if (transitionPending) return;
      unlockAudio();
      playSound('click');
      var result = actions.onHint();
      handleAction(result, true);
    });

    if (els.revealBtn) els.revealBtn.addEventListener('click', function () {
      if (transitionPending) return;
      unlockAudio();
      playSound('click');
      var result = actions.onReveal();
      handleAction(result, true);
    });

    $$('.restart-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        unlockAudio();
        playSound('click');
        var result = (btn.getAttribute('data-action') === 'next')
          ? actions.onNextGuest()
          : actions.onRestart();
        handleAction(result, false);
      });
    });

    document.addEventListener('click', unlockAudio, { once: true });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') toggleBook(false);
    });

    var storage = {
      save: function (data) {
        try { localStorage.setItem('glotok_truth_v2', JSON.stringify(data)); } catch (e) {}
      },
      load: function () {
        try {
          var raw = localStorage.getItem('glotok_truth_v2');
          return raw ? JSON.parse(raw) : null;
        } catch (e) { return null; }
      },
      clear: function () {
        try { localStorage.removeItem('glotok_truth_v2'); } catch (e) {}
      }
    };

    var rng = function () { return Math.random(); };

    model = global.GameCore.createGame({ storage: storage, rng: rng });
    actions = model.actions;

    var state = model.getState();
    renderScreen(state.screen);

    if (state.screen === 'bar') {
      renderBar(false);
    } else if (state.screen === 'reveal') {
      renderReveal(model.buildRevealVM());
    } else if (state.screen === 'drunk') {
      renderDrunk(model.buildDrunkVM());
    } else if (state.screen === 'final') {
      renderFinal(model.buildFinalVM());
    }
  }

  document.addEventListener('DOMContentLoaded', init);

})(typeof window !== 'undefined' ? window : this);