// Fills in the download button from the release config written by CI.
;(function () {
  var apk = window.SL_APK
  if (!apk) return
  var link = document.getElementById('apk-link')
  var meta = document.getElementById('apk-meta')
  if (link) link.setAttribute('href', apk.file)
  if (meta && apk.version !== 'dev') {
    meta.textContent = 'Version ' + apk.version + ' · ' + (apk.sizeMb || '?') + ' MB · Android 7 and up · Free, no ads, no account'
  }
})()
