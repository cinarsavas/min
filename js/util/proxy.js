let proxyConfig = {}

// Min+: DPI bypass can override the user's proxy (see main/plusMain.js)
global.plusProxyOverride = null

function getEffectiveProxyConfig () {
  return global.plusProxyOverride || proxyConfig
}

global.plusApplyProxy = function () {
  const config = getEffectiveProxyConfig()
  webContents.getAllWebContents().forEach(wc => wc.session && wc.session.setProxy(config))
  try { session.defaultSession.setProxy(config) } catch (e) {}
  try { session.fromPartition('persist:webcontent').setProxy(config) } catch (e) {}
}

settings.listen('proxy', (proxy = {}) => {
  switch (proxy.type) {
    case 1:
      proxyConfig = {
        pacScript: '',
        proxyRules: proxy.proxyRules,
        proxyBypassRules: proxy.proxyBypassRules
      }
      break
    case 2:
      proxyConfig.pacScript = proxy.pacScript
      break
    default:
      proxyConfig = {}
  }

  if (app.isReady()) {
    global.plusApplyProxy()
  }
})

app.on('session-created', session => session.setProxy(getEffectiveProxyConfig()))
