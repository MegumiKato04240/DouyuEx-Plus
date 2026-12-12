# DouyuEx adapted release

This branch follows the upstream `master` branch and adds compatibility fixes for the current Douyu room layout. It also removes the FKBUFF toolbar promotion.

The adapted build includes one-click viewing mode, room-specific settings, player stall recovery, an optional performance panel, and settings backup and restore. It also carries the upstream arena improvements.

## Build and test

Install dependencies with `npm ci`, then run `npm run build` and `npm test`. The build regenerates the upstream bundle from `src/`, applies the compatibility adapter in `tools/`, and writes the installable script to `dist/douyuex.user.js`.

Set `DOUYUEX_GITHUB_OWNER=MegumiKato04240` when building. The userscript metadata then points to the latest GitHub Release asset.

## Install

Install `dist/douyuex.user.js` with Tampermonkey. Releases attach the same file as `douyuex.user.js`.

The original project and its MIT license remain attributed to qianjiachun. This branch contains local compatibility and viewing tools. The FKBUFF promotional button and link are omitted.
