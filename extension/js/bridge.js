/* Meowton — ponte tra il pannello e After Effects (ExtendScript) */
(function (N) {
  'use strict';
  (N.MODULES = N.MODULES || {})['bridge.js'] = '0.7.1';   // controllato dalla Diagnostica

  var cs = (typeof CSInterface !== 'undefined' && window.__adobe_cep__) ? new CSInterface() : null;

  N.Bridge = {
    inHost: !!cs,

    /* Chiama una funzione di jsx/host.jsx. Gli argomenti vengono passati come stringhe JSON. */
    call: function (fn) {
      var args = Array.prototype.slice.call(arguments, 1), t0 = Date.now();
      var log = function (level, msg) { if (N.log) N.log(level, 'bridge', fn + ': ' + msg + ' (' + (Date.now() - t0) + ' ms)'); };
      return new Promise(function (resolve, reject) {
        if (!cs) return reject(new Error('Il pannello non è aperto dentro After Effects.'));
        var script = fn + '(' + args.map(function (a) { return JSON.stringify(a); }).join(',') + ')';
        cs.evalScript(script, function (res) {
          if (res === 'EvalScript error.' || res === undefined || res === null) {
            // di solito: host.jsx non caricato o di una versione vecchia (la funzione non esiste)
            log('error', 'EvalScript error');
            return reject(new Error('Errore nello script di After Effects (' + fn + '). Se è appena stato aggiornato Meowton, chiudi e riapri il pannello.'));
          }
          var out;
          try { out = JSON.parse(res); } catch (e) { log('error', 'risposta non valida: ' + String(res).slice(0, 200)); return reject(new Error('Risposta non valida da After Effects: ' + res)); }
          if (out.ok) { log('debug', 'ok'); resolve(out.data); } else { log('error', out.error); reject(new Error(out.error)); }
        });
      });
    }
  };
})(window.Meowton = window.Meowton || {});
