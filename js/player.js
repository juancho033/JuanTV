class JuanTVPlayer {
  constructor(videoElement) {
    this.video = videoElement;
    this.hls = null;
    this.currentUrl = '';
    this.isLive = false;
    this.isPlaying = false;
    this.isReloading = false;

    this._setupEventListeners();
  }

  _setupEventListeners() {
    this.video.addEventListener('error', (e) => {
      const mediaError = this.video.error;
      let message = 'Error desconocido al reproducir';
      if (mediaError) {
        switch (mediaError.code) {
          case MediaError.MEDIA_ERR_ABORTED:
            message = 'La reproducción fue cancelada';
            break;
          case MediaError.MEDIA_ERR_NETWORK:
            message = 'Error de red - el servidor no responde o la conexión se perdió';
            break;
          case MediaError.MEDIA_ERR_DECODE:
            message = 'Error al decodificar el video - formato no soportado';
            break;
          case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
            message = 'El formato del video no es soportado por el navegador';
            break;
        }
      }
      this._onError(message);
    });

    this.video.addEventListener('timeupdate', () => {
      if (!this.isReloading && this.video.duration) {
        this._onTimeUpdate(this.video.currentTime, this.video.duration);
      }
    });

    this.video.addEventListener('loadedmetadata', () => {
      this.isLive = !isFinite(this.video.duration);
      this._onMetaLoaded(this.video.duration);
    });

    this.video.addEventListener('play', () => {
      this.isPlaying = true;
      this._onPlayStateChange(true);
    });

    this.video.addEventListener('pause', () => {
      this.isPlaying = false;
      this._onPlayStateChange(false);
    });

    this.video.addEventListener('waiting', () => {
      this._onBuffering(true);
    });

    this.video.addEventListener('canplay', () => {
      this._onBuffering(false);
    });

    this.video.addEventListener('ended', () => {
      this.isPlaying = false;
      this._onPlayStateChange(false);
    });
  }

  load(url) {
    if (!url) return;

    this.destroy();
    this.currentUrl = url;
    this.isReloading = false;

    const isM3U8 = url.includes('.m3u8') || url.includes('playlist');

    if (isM3U8 && Hls.isSupported()) {
      this._loadWithHLS(url);
    } else {
      this._loadNative(url);
    }
  }

  _loadWithHLS(url) {
    this.hls = new Hls({
      enableWorker: true,
      lowLatencyMode: false,
      fragLoadingTimeOut: 30000,
      manifestLoadingTimeOut: 30000,
      levelLoadingTimeOut: 30000,
    });

    this.hls.loadSource(url);
    this.hls.attachMedia(this.video);

    this.hls.on(Hls.Events.MANIFEST_PARSED, () => {
      this._onStatus('Cargando...');
      this.video.play().catch(() => {});
    });

    this.hls.on(Hls.Events.ERROR, (event, data) => {
      const errorMap = {
        [Hls.ErrorTypes.NETWORK_ERROR]: {
          [Hls.ErrorDetails.MANIFEST_LOAD_ERROR]: 'Error al cargar la lista de reproducción - el servidor no responde',
          [Hls.ErrorDetails.MANIFEST_LOAD_TIMEOUT]: 'Tiempo de espera agotado al cargar el stream',
          [Hls.ErrorDetails.FRAG_LOAD_ERROR]: 'Error al cargar un segmento del video',
          [Hls.ErrorDetails.LEVEL_LOAD_ERROR]: 'Error al cargar la calidad del stream',
        },
        [Hls.ErrorTypes.MEDIA_ERROR]: {
          [Hls.ErrorDetails.BUFFER_APPEND_ERROR]: 'Error al procesar el video',
        }
      };

      const errCat = errorMap[data.type];
      if (errCat && errCat[data.details]) {
        this._onError(errCat[data.details]);
      } else if (data.type === Hls.ErrorTypes.NETWORK_ERROR && data.fatal) {
        this._onError('Error de conexión - verifica que el enlace sea correcto y el servidor esté activo');
      } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR && data.fatal) {
        this._onError('Error al reproducir el video - formato no soportado o stream corrupto');
      }

      if (data.fatal) {
        switch (data.type) {
          case Hls.ErrorTypes.NETWORK_ERROR:
            this._onError('Error de red - el servidor no está disponible. Verifica el enlace.');
            break;
          case Hls.ErrorTypes.MEDIA_ERROR:
            this._onError('Error de reproducción. Reintentando...');
            this._recoverMediaError();
            break;
          default:
            this._onError('Error desconocido en el stream. Recarga el reproductor.');
            break;
        }
      }
    });
  }

  _recoverMediaError() {
    if (this.hls) {
      this.hls.recoverMediaError();
    }
  }

  _loadNative(url) {
    this.video.src = url;
    this.video.load();
    this.video.play().catch(() => {});
    this._onStatus('Conectando...');
  }

  play() {
    if (this.video.paused) {
      this.video.play().catch(() => {});
    } else {
      this.video.pause();
    }
  }

  seekTo(time) {
    if (isFinite(this.video.duration)) {
      this.video.currentTime = time;
    }
  }

  setVolume(level) {
    this.video.volume = Math.max(0, Math.min(1, level));
  }

  toggleFullscreen(container) {
    if (!document.fullscreenElement) {
      if (container.requestFullscreen) {
        container.requestFullscreen();
      } else if (container.webkitRequestFullscreen) {
        container.webkitRequestFullscreen();
      } else if (container.msRequestFullscreen) {
        container.msRequestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      } else if (document.msExitFullscreen) {
        document.msExitFullscreen();
      }
    }
  }

  reload() {
    this._onStatus('Recargando...');
    this.isReloading = true;
    const url = this.currentUrl;
    this.destroy();
    setTimeout(() => {
      this.load(url);
      this.isReloading = false;
    }, 300);
  }

  destroy() {
    if (this.hls) {
      this.hls.destroy();
      this.hls = null;
    }
    this.video.removeAttribute('src');
    this.video.load();
    this.currentUrl = '';
  }

  _onError(msg) { this._trigger('error', msg); }
  _onStatus(msg) { this._trigger('status', msg); }
  _onPlayStateChange(p) { this._trigger('playstate', p); }
  _onTimeUpdate(t, d) { this._trigger('timeupdate', { current: t, duration: d }); }
  _onMetaLoaded(d) { this._trigger('metaloaded', d); }
  _onBuffering(b) { this._trigger('buffering', b); }

  _trigger(event, data) {
    const evt = new CustomEvent('juantv:' + event, { detail: data });
    this.video.dispatchEvent(evt);
  }
}
