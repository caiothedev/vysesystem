// No monorepo o babel-preset-expo fica no node_modules da raiz e o expo-router fica no do app, então o preset
// não acha o expo-router e deixa de ligar o plugin que resolve as rotas (process.env.EXPO_ROUTER_APP_ROOT).
// Aqui o plugin é ligado à mão só nesse caso, para não rodar duas vezes se um dia o expo-router subir para a raiz.
const path = require("node:path")

function presetFindsRouter() {
    try {
        require.resolve("expo-router", { paths: [path.dirname(require.resolve("babel-preset-expo"))] })
        return true
    } catch {
        return false
    }
}

module.exports = function (api) {
    api.cache(true)
    const plugins = presetFindsRouter() ? [] : [require("babel-preset-expo/build/expo-router-plugin").expoRouterBabelPlugin]
    return { presets: ["babel-preset-expo"], plugins }
}