// Metro no monorepo: o react-native e outras dependências ficam no node_modules da raiz, onde também está o
// React do app web (outra versão). Aqui o React é sempre resolvido a partir do app mobile, para o bundle ter
// uma cópia só e na versão que o React Native espera.
const path = require("node:path")
const { getDefaultConfig } = require("expo/metro-config")

const config = getDefaultConfig(__dirname)
const PINNED = new Set(["react", "react-dom"])
const appOrigin = path.join(__dirname, "package.json")

config.resolver.resolveRequest = (context, moduleName, platform) => {
    const name = moduleName.startsWith("@") ? moduleName.split("/").slice(0, 2).join("/") : moduleName.split("/")[0]
    if (PINNED.has(name)) {
        return context.resolveRequest({ ...context, originModulePath: appOrigin }, moduleName, platform)
    }
    return context.resolveRequest(context, moduleName, platform)
}

module.exports = config