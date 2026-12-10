// Lettura dei pacchetti del sensore WitMotion WT901BLECL / WT9011DCL (Bluetooth 5.0).
// Stesso formato via USB (seriale 115200) e via Bluetooth (notifiche su ffe4).
// Pacchetti:
//   0x55 0x61 + 18 byte: accelerazione, velocità angolare, angoli (int16, prima il byte basso)
//   0x55 0x71 + registro (2 byte) + 8 registri (int16): risposta a FF AA 27 reg 00
//   0x55 0x5X + 8 byte + somma: formato «classico» a 11 byte (se il sensore è impostato così)
(function (radice) {
  "use strict";

  const REG = { MAG: 0x3a, QUAT: 0x51, TEMP: 0x40, BATT: 0x64, VERS: 0x2e };

  function comandoLeggi(reg) {
    return new Uint8Array([0xff, 0xaa, 0x27, reg & 0xff, 0x00]);
  }

  // Batteria al litio: tensione -> percentuale circa (curva tipica a riposo).
  const CURVA = [[4.15, 100], [4.05, 90], [3.97, 80], [3.9, 70], [3.84, 60], [3.8, 50],
                 [3.77, 40], [3.74, 30], [3.7, 20], [3.65, 10], [3.5, 5], [3.3, 0]];
  function percentualeBatteria(v) {
    if (v >= CURVA[0][0]) return 100;
    for (let i = 1; i < CURVA.length; i++) {
      const [v1, p1] = CURVA[i - 1], [v2, p2] = CURVA[i];
      if (v >= v2) return Math.round(p2 + (v - v2) / (v1 - v2) * (p1 - p2));
    }
    return 0;
  }

  function creaLettore(suDato) {
    let buf = new Uint8Array(0);
    const conti = { p61: 0, p71: 0, p5x: 0, scartati: 0 };

    function i16(p, o) { return ((p[o + 1] << 8 | p[o]) << 16) >> 16; }

    function pacchetto20(p) {
      const f = p[1];
      if (f === 0x61) {
        conti.p61++;
        suDato({
          tipo: "moto",
          acc: [i16(p, 2), i16(p, 4), i16(p, 6)].map(x => x / 32768 * 16),
          gyro: [i16(p, 8), i16(p, 10), i16(p, 12)].map(x => x / 32768 * 2000),
          ang: [i16(p, 14), i16(p, 16), i16(p, 18)].map(x => x / 32768 * 180),
        });
      } else {
        conti.p71++;
        const reg = p[2] | (p[3] << 8);
        const v = [];
        for (let k = 0; k < 8; k++) v.push(i16(p, 4 + 2 * k));
        if (reg === REG.MAG) suDato({ tipo: "mag", mag: v.slice(0, 3) });
        else if (reg === REG.QUAT) suDato({ tipo: "quat", quat: v.slice(0, 4).map(x => x / 32768) });
        else if (reg === REG.TEMP) suDato({ tipo: "temp", temp: v[0] / 100 });
        else if (reg === REG.BATT) {
          const volt = v[0] / 100;
          suDato({ tipo: "batt", volt, perc: percentualeBatteria(volt) });
        } else if (reg === REG.VERS) suDato({ tipo: "vers", vers: v[0] & 0xffff });
        else suDato({ tipo: "reg", reg, valori: v });
      }
    }

    function pacchetto11(p) {
      conti.p5x++;
      const v = [i16(p, 2), i16(p, 4), i16(p, 6), i16(p, 8)];
      switch (p[1]) {
        case 0x51: suDato({ tipo: "acc11", acc: v.slice(0, 3).map(x => x / 32768 * 16), temp: v[3] / 100 }); break;
        case 0x52: suDato({ tipo: "gyro11", gyro: v.slice(0, 3).map(x => x / 32768 * 2000) }); break;
        case 0x53: suDato({ tipo: "ang11", ang: v.slice(0, 3).map(x => x / 32768 * 180) }); break;
        case 0x54: suDato({ tipo: "mag", mag: v.slice(0, 3) }); break;
        case 0x59: suDato({ tipo: "quat", quat: v.map(x => x / 32768) }); break;
      }
    }

    function aggiungi(pezzo) {
      const nuovo = new Uint8Array(buf.length + pezzo.length);
      nuovo.set(buf); nuovo.set(pezzo, buf.length);
      buf = nuovo;
      let i = 0;
      while (buf.length - i >= 2) {
        if (buf[i] !== 0x55) { i++; conti.scartati++; continue; }
        const f = buf[i + 1];
        if (f === 0x61 || f === 0x71) {
          if (buf.length - i < 20) break;
          pacchetto20(buf.subarray(i, i + 20));
          i += 20;
        } else if ((f & 0xf0) === 0x50) {
          if (buf.length - i < 11) break;
          let somma = 0;
          for (let k = 0; k < 10; k++) somma += buf[i + k];
          if ((somma & 0xff) === buf[i + 10]) { pacchetto11(buf.subarray(i, i + 11)); i += 11; }
          else { i++; conti.scartati++; }
        } else { i++; conti.scartati++; }
      }
      buf = buf.slice(i);
      if (buf.length > 4096) buf = new Uint8Array(0);
    }

    return { aggiungi, conti };
  }

  const wit = { creaLettore, comandoLeggi, percentualeBatteria, REG };
  if (typeof module !== "undefined" && module.exports) module.exports = wit;
  else radice.wit = wit;
})(this);
