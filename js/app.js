(function() {
  const DOM = {
    video: document.getElementById('video-player'),
    channelList: document.getElementById('channel-list'),
    playlistSelect: document.getElementById('playlist-select'),
    customUrl: document.getElementById('custom-url'),
    loadUrlBtn: document.getElementById('load-url-btn'),
    urlError: document.getElementById('url-error'),
    channelSearch: document.getElementById('channel-search'),
    playPauseBtn: document.getElementById('play-pause-btn'),
    reloadBtn: document.getElementById('reload-btn'),
    seekBar: document.getElementById('seek-bar'),
    progressCurrent: document.getElementById('progress-current'),
    progressDuration: document.getElementById('progress-duration'),
    fullscreenBtn: document.getElementById('fullscreen-btn'),
    volumeBar: document.getElementById('volume-bar'),
    volumeBtn: document.getElementById('volume-btn'),
    playerContainer: document.getElementById('player-container'),
    videoContainer: document.querySelector('.video-container'),
    controlsBar: document.querySelector('.controles-barra'),
    playerStatus: document.getElementById('player-status'),
    channelLogo: document.getElementById('channel-logo'),
    channelName: document.getElementById('channel-name'),
    errorContainer: document.getElementById('error-container'),
    errorTitle: document.getElementById('error-title'),
    errorMessage: document.getElementById('error-message'),
    errorReloadBtn: document.getElementById('error-reload-btn'),
    errorDismissBtn: document.getElementById('error-dismiss-btn'),
    sidebarToggle: document.getElementById('sidebar-toggle'),
    sidebar: document.getElementById('sidebar'),
  };

  const player = new JuanTVPlayer(DOM.video);
  let channels = [];
  let currentChannelIndex = -1;
  let isSeeking = false;
  let controlsTimeout = null;

  function init() {
    bindEvents();
    loadDefaultPlaylist();
    const hint = document.getElementById('shortcuts-hint');
    if (hint) {
      hint.classList.add('show');
      setTimeout(() => hint.classList.remove('show'), 5000);
    }
  }

  function bindEvents() {
    DOM.playlistSelect.addEventListener('change', onPlaylistChange);
    DOM.loadUrlBtn.addEventListener('click', onCustomUrlLoad);
    DOM.customUrl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') onCustomUrlLoad();
    });
    DOM.channelSearch.addEventListener('input', renderChannels);
    DOM.playPauseBtn.addEventListener('click', () => player.play());
    DOM.reloadBtn.addEventListener('click', () => player.reload());
    DOM.seekBar.addEventListener('input', function() {
      isSeeking = true;
      if (isFinite(player.video.duration)) {
        const time = (this.value / 100) * player.video.duration;
        DOM.progressCurrent.textContent = formatTime(time);
      }
    });
    DOM.seekBar.addEventListener('change', function() {
      isSeeking = false;
      if (isFinite(player.video.duration)) {
        const time = (this.value / 100) * player.video.duration;
        player.seekTo(time);
      }
    });
    DOM.fullscreenBtn.addEventListener('click', () => player.toggleFullscreen(DOM.videoContainer));
    DOM.volumeBar.addEventListener('input', function() {
      player.setVolume(parseFloat(this.value));
    });
    DOM.volumeBtn.addEventListener('click', () => {
      if (player.video.volume > 0) {
        player.video.dataset.lastVolume = player.video.volume;
        player.setVolume(0);
        DOM.volumeBar.value = 0;
      } else {
        const last = parseFloat(player.video.dataset.lastVolume) || 0.5;
        player.setVolume(last);
        DOM.volumeBar.value = last;
      }
    });
    DOM.errorReloadBtn.addEventListener('click', () => {
      DOM.errorContainer.classList.add('hidden');
      player.reload();
    });
    DOM.errorDismissBtn.addEventListener('click', () => {
      DOM.errorContainer.classList.add('hidden');
    });

    DOM.sidebarToggle.addEventListener('click', () => {
      DOM.sidebar.classList.toggle('collapsed');
    });

    DOM.videoContainer.addEventListener('mousemove', () => {
      DOM.controlsBar.classList.remove('hidden');
      DOM.controlsBar.style.opacity = '1';
      DOM.controlsBar.style.pointerEvents = 'auto';
      clearTimeout(controlsTimeout);
      controlsTimeout = setTimeout(() => {
        if (!DOM.controlsBar.matches(':hover')) {
          DOM.controlsBar.classList.add('hidden');
        }
      }, 3000);
    });

    DOM.controlsBar.addEventListener('mouseenter', () => {
      clearTimeout(controlsTimeout);
      DOM.controlsBar.classList.remove('hidden');
      DOM.controlsBar.style.opacity = '1';
      DOM.controlsBar.style.pointerEvents = 'auto';
    });

    DOM.controlsBar.addEventListener('mouseleave', () => {
      controlsTimeout = setTimeout(() => {
        DOM.controlsBar.classList.add('hidden');
      }, 1500);
    });

    DOM.video.addEventListener('juantv:error', (e) => showError('Error de reproducción', e.detail));
    DOM.video.addEventListener('juantv:status', (e) => {
      DOM.playerStatus.textContent = e.detail;
    });
    DOM.video.addEventListener('juantv:playstate', (e) => {
      updatePlayPauseIcon(e.detail);
    });
    DOM.video.addEventListener('juantv:timeupdate', (e) => {
      if (!isSeeking) {
        const { current, duration } = e.detail;
        DOM.progressCurrent.textContent = formatTime(current);
        DOM.progressDuration.textContent = formatTime(duration);
        if (isFinite(duration) && duration > 0) {
          DOM.seekBar.value = (current / duration) * 100;
        }
      }
    });
    DOM.video.addEventListener('juantv:metaloaded', () => {
      DOM.playerStatus.textContent = 'Reproduciendo';
    });
    DOM.video.addEventListener('juantv:buffering', (e) => {
      if (e.detail) DOM.playerStatus.textContent = 'Cargando...';
      else DOM.playerStatus.textContent = 'Reproduciendo';
    });

    document.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      switch (e.key) {
        case ' ':
          e.preventDefault();
          player.play();
          break;
        case 'r':
        case 'R':
          player.reload();
          break;
        case 'f':
        case 'F':
          player.toggleFullscreen(DOM.videoContainer);
          break;
        case 'm':
        case 'M':
          DOM.volumeBtn.click();
          break;
      }
    });
  }

  function loadDefaultPlaylist() {
    loadM3U('https://iptv-org.github.io/iptv/regions/latam.m3u');
  }

  function onPlaylistChange() {
    const url = DOM.playlistSelect.value;
    if (url) {
      clearError();
      loadM3U(url);
    }
  }

  function onCustomUrlLoad() {
    const url = DOM.customUrl.value.trim();
    if (!url) {
      DOM.urlError.textContent = 'Ingresa una URL de lista M3U';
      return;
    }
    clearError();

    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      DOM.urlError.textContent = 'URL inválida - debe comenzar con http:// o https://';
      return;
    }

    DOM.playlistSelect.value = '';
    loadM3U(url);
  }

  async function loadM3U(url) {
    DOM.channelList.innerHTML = '<div class="loading"><div class="spinner"></div><br>Cargando lista...</div>';
    channels = [];
    currentChannelIndex = -1;

    try {
      const response = await fetch(url, { mode: 'cors' });

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error('La URL no fue encontrada (404) - verifica que el enlace sea correcto');
        } else if (response.status >= 500) {
          throw new Error('El servidor está caído (error ' + response.status + ') - inténtalo más tarde');
        } else if (response.status === 403) {
          throw new Error('Acceso denegado (403) - el servidor bloqueó la solicitud');
        } else {
          throw new Error('Error del servidor (HTTP ' + response.status + ')');
        }
      }

      const text = await response.text();

      const result = M3UParser.validateM3U(text);
      if (!result.valid) {
        throw new Error(result.reason);
      }

      channels = result.channels;
      renderChannels();
      DOM.playerStatus.textContent = channels.length + ' canales cargados';

      if (channels.length > 0) {
        selectChannel(0);
      }
    } catch (err) {
      if (err.name === 'TypeError' && err.message.includes('fetch')) {
        DOM.channelList.innerHTML = '<div class="loading" style="color: var(--danger);">Error de conexión - no se pudo acceder a la URL. Verifica el enlace o prueba con otro.</div>';
      } else {
        DOM.channelList.innerHTML = '<div class="loading" style="color: var(--danger);">' + escapeHtml(err.message) + '</div>';
      }
      if (DOM.customUrl.value.trim()) {
        DOM.urlError.textContent = err.message;
      }
    }
  }

  function renderChannels() {
    const query = DOM.channelSearch.value.toLowerCase().trim();
    let filtered = channels;

    if (query) {
      filtered = channels.filter(ch =>
        ch.name.toLowerCase().includes(query) ||
        ch.group.toLowerCase().includes(query)
      );
    }

    if (filtered.length === 0) {
      DOM.channelList.innerHTML = '<div class="loading">' +
        (query ? 'No se encontraron canales con "' + escapeHtml(query) + '"' : 'No hay canales disponibles') +
        '</div>';
      return;
    }

    const groups = {};
    filtered.forEach(ch => {
      const g = ch.group || 'General';
      if (!groups[g]) groups[g] = [];
      groups[g].push(ch);
    });

    let html = '';
    for (const [groupName, groupChannels] of Object.entries(groups)) {
      html += '<div class="channel-group">';
      groupChannels.forEach((ch, i) => {
        const isActive = channels.indexOf(ch) === currentChannelIndex;
        html += `
          <div class="channel-item ${isActive ? 'active' : ''}" data-index="${channels.indexOf(ch)}">
            <img class="channel-item-logo" src="${ch.tvgLogo || ''}" alt="" loading="lazy" onerror="this.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2236%22 height=%2236%22><rect fill=%22%232e7d32%22 width=%2236%22 height=%2236%22/><text x=%2218%22 y=%2222%22 text-anchor=%22middle%22 fill=%22%23fdd835%22 font-size=%2214%22 font-weight=%22bold%22 font-family=%22sans-serif%22>${escapeHtml(ch.name.charAt(0).toUpperCase())}</text></svg>'">
            <div class="channel-item-info">
              <div class="channel-item-name">${escapeHtml(ch.name)}</div>
              <div class="channel-item-group">${escapeHtml(ch.group || 'General')}</div>
            </div>
          </div>`;
      });
    }

    DOM.channelList.innerHTML = html;

    DOM.channelList.querySelectorAll('.channel-item').forEach(el => {
      el.addEventListener('click', function() {
        const idx = parseInt(this.dataset.index);
        selectChannel(idx);
      });
    });
  }

  function selectChannel(index) {
    if (index < 0 || index >= channels.length) return;
    currentChannelIndex = index;
    const ch = channels[index];

    DOM.channelName.textContent = ch.name;
    if (ch.tvgLogo) {
      DOM.channelLogo.src = ch.tvgLogo;
      DOM.channelLogo.style.display = 'block';
    } else {
      DOM.channelLogo.style.display = 'none';
    }

    renderChannels();

    const items = DOM.channelList.querySelectorAll('.channel-item');
    if (items[index]) {
      items[index].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    player.load(ch.url);
    DOM.playerStatus.textContent = 'Conectando...';
    DOM.errorContainer.classList.add('hidden');
    DOM.controlsBar.classList.remove('hidden');
    DOM.controlsBar.style.opacity = '1';
    DOM.controlsBar.style.pointerEvents = 'auto';
    clearTimeout(controlsTimeout);
    controlsTimeout = setTimeout(() => {
      DOM.controlsBar.classList.add('hidden');
    }, 3000);
  }

  function updatePlayPauseIcon(playing) {
    if (playing) {
      DOM.playPauseBtn.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24"><rect x="6" y="4" width="4" height="16" fill="white"/><rect x="14" y="4" width="4" height="16" fill="white"/></svg>';
    } else {
      DOM.playPauseBtn.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24"><polygon points="6,4 20,12 6,20" fill="white"/></svg>';
    }
  }

  function showError(title, message) {
    DOM.errorTitle.textContent = title;
    DOM.errorMessage.textContent = message;
    DOM.errorContainer.classList.remove('hidden');
  }

  function clearError() {
    DOM.urlError.textContent = '';
  }

  function formatTime(seconds) {
    if (!seconds || !isFinite(seconds)) return '00:00';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    if (h > 0) {
      return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  document.addEventListener('DOMContentLoaded', init);
  if (document.readyState !== 'loading') init();
})();
