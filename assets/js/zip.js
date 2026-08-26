/* Arquivos ZIP válidos, em UTF-8, gerados integralmente no navegador. */
(function initializeZip(global) {
    'use strict';

    const app = global.ChatUI;
    const encoder = new TextEncoder();
    const crcTable = new Uint32Array(256);

    for (let index = 0; index < crcTable.length; index += 1) {
        let value = index;
        for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
        crcTable[index] = value >>> 0;
    }

    function crc32(bytes) {
        let value = 0xffffffff;
        for (const byte of bytes) value = crcTable[(value ^ byte) & 0xff] ^ (value >>> 8);
        return (value ^ 0xffffffff) >>> 0;
    }

    function dosTimestamp(timestamp) {
        const candidate = new Date(Number(timestamp) || Date.now());
        const date = Number.isNaN(candidate.getTime()) ? new Date() : candidate;
        const year = Math.min(2107, Math.max(1980, date.getFullYear()));
        return {
            time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
            date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
        };
    }

    function create(entries) {
        const source = Array.isArray(entries) ? entries : [];
        if (!source.length) throw new Error('Adicione pelo menos um arquivo ou pasta antes de exportar.');
        if (source.length > 65535) throw new Error('A quantidade de arquivos ultrapassa o limite do formato ZIP.');

        const locals = [];
        const central = [];
        let offset = 0;

        source.forEach(item => {
            const folder = item.type === 'folder';
            const path = `${String(item.path || '').replace(/^\/+|\/+$/g, '')}${folder ? '/' : ''}`;
            if (!path || path.includes('\\') || path.split('/').includes('..')) throw new Error('Caminho inválido durante a criação do ZIP.');
            const name = encoder.encode(path);
            const content = folder ? new Uint8Array() : item.content instanceof Uint8Array ? item.content : encoder.encode(String(item.content || ''));
            if (name.length > 65535 || content.length > 0xffffffff) throw new Error('Arquivo maior do que o formato ZIP clássico permite.');
            const checksum = crc32(content);
            const stamp = dosTimestamp(item.updatedAt);
            const local = new Uint8Array(30 + name.length);
            const localView = new DataView(local.buffer);
            localView.setUint32(0, 0x04034b50, true);
            localView.setUint16(4, 20, true);
            localView.setUint16(6, 0x0800, true);
            localView.setUint16(10, stamp.time, true);
            localView.setUint16(12, stamp.date, true);
            localView.setUint32(14, checksum, true);
            localView.setUint32(18, content.length, true);
            localView.setUint32(22, content.length, true);
            localView.setUint16(26, name.length, true);
            local.set(name, 30);
            locals.push(local, content);

            const record = new Uint8Array(46 + name.length);
            const recordView = new DataView(record.buffer);
            recordView.setUint32(0, 0x02014b50, true);
            recordView.setUint16(4, 20, true);
            recordView.setUint16(6, 20, true);
            recordView.setUint16(8, 0x0800, true);
            recordView.setUint16(12, stamp.time, true);
            recordView.setUint16(14, stamp.date, true);
            recordView.setUint32(16, checksum, true);
            recordView.setUint32(20, content.length, true);
            recordView.setUint32(24, content.length, true);
            recordView.setUint16(28, name.length, true);
            recordView.setUint32(38, folder ? 0x10 : 0, true);
            recordView.setUint32(42, offset, true);
            record.set(name, 46);
            central.push(record);
            offset += local.length + content.length;
            if (offset > 0xffffffff) throw new Error('O projeto ultrapassa o tamanho máximo do ZIP clássico.');
        });

        const centralSize = central.reduce((total, item) => total + item.length, 0);
        const ending = new Uint8Array(22);
        const endingView = new DataView(ending.buffer);
        endingView.setUint32(0, 0x06054b50, true);
        endingView.setUint16(8, source.length, true);
        endingView.setUint16(10, source.length, true);
        endingView.setUint32(12, centralSize, true);
        endingView.setUint32(16, offset, true);
        return new Blob([...locals, ...central, ending], { type: 'application/zip' });
    }

    app.zip = Object.freeze({ create, crc32, dosTimestamp });
})(window);
