// Module vide pour les imports Node (fs, path...) que certains paquets
// conditionnent par un `if (ENVIRONMENT_IS_NODE)` jamais vrai côté
// navigateur — voir next.config.ts (resolveAlias) pour @techstark/opencv-js,
// dont le bundle UMD référence `require("fs")` même si ce chemin n'est
// jamais exécuté dans un navigateur.
module.exports = {};
