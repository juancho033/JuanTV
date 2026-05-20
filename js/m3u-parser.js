class M3UParser {
  static parse(data) {
    const lines = data.split('\n');
    const channels = [];
    let current = null;

    for (let line of lines) {
      line = line.trim();
      if (!line) continue;

      if (line.startsWith('#EXTM3U')) continue;

      if (line.startsWith('#EXTINF:')) {
        current = this._parseExtinf(line);
        continue;
      }

      if (line.startsWith('#EXTVLCOPT:')) continue;
      if (line.startsWith('#')) continue;

      if (current && line) {
        current.url = line;
        channels.push(current);
        current = null;
      }
    }

    return channels;
  }

  static _parseExtinf(line) {
    const info = {
      name: 'Unknown',
      tvgId: '',
      tvgLogo: '',
      group: 'General',
      url: ''
    };

    const idMatch = line.match(/tvg-id="([^"]*)"/);
    if (idMatch) info.tvgId = idMatch[1];

    const logoMatch = line.match(/tvg-logo="([^"]*)"/);
    if (logoMatch) info.tvgLogo = logoMatch[1];

    const groupMatch = line.match(/group-title="([^"]*)"/);
    if (groupMatch) info.group = groupMatch[1];

    const commaIdx = line.lastIndexOf(',');
    if (commaIdx !== -1) {
      const namePart = line.substring(commaIdx + 1).trim();
      const qualityMatch = namePart.match(/^(.+?)\s*\((\d+p|\d+i)\)/);
      if (qualityMatch) {
        info.name = qualityMatch[1].trim();
        info.quality = qualityMatch[2];
      } else {
        info.name = namePart;
      }
    }

    return info;
  }

  static validateM3U(data) {
    if (!data || data.trim().length === 0) {
      return { valid: false, reason: 'El contenido del archivo está vacío' };
    }
    if (!data.startsWith('#EXTM3U')) {
      return { valid: false, reason: 'El archivo no es un M3U válido (falta #EXTM3U)' };
    }
    const channels = M3UParser.parse(data);
    if (channels.length === 0) {
      return { valid: false, reason: 'No se encontraron canales en la lista' };
    }
    const validUrls = channels.filter(c => c.url && (c.url.startsWith('http://') || c.url.startsWith('https://') || c.url.startsWith('rtmp://')));
    if (validUrls.length === 0) {
      return { valid: false, reason: 'No se encontraron URLs de streaming válidas en la lista' };
    }
    return { valid: true, channels };
  }
}
