/* Shared native bridge (ES5). Used by onboarding and main GUI.
   JS -> Java : TorgramNative.call(id, method, jsonString)
   Java -> JS : window.TorgramNativeResponse(id, jsonString)
   A response containing an "error" field is a failure; anything else is success. */
(function () {
  'use strict';
  var pending = {};
  var nextId = 1;

  window.Torgram = {
    call: function (method, data, callback) {
      var native = window.TorgramNative;
      var id;
      if (!native || typeof native.call !== 'function') {
        callback(new Error('Torgram native bridge is not available.'));
        return;
      }
      id = String(nextId++);
      pending[id] = callback;
      try {
        native.call(id, method, JSON.stringify(data || {}));
      } catch (e) {
        delete pending[id];
        callback(e);
      }
    },
    go: function (page) {
      /* replace() keeps onboarding out of the back stack */
      window.location.replace(page);
    }
  };

  window.TorgramNativeResponse = function (id, payload) {
    var callback = pending[id];
    var result = null;
    if (!callback) return;
    delete pending[id];
    try { result = payload ? JSON.parse(payload) : {}; }
    catch (e) { callback(new Error('Invalid response from Torgram core.')); return; }
    if (result && result.error) callback(new Error(String(result.error)));
    else callback(null, result);
  };
}());
