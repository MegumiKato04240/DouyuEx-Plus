function initPkg_ExpandTool_FullScreen() {
    ExpandTool_FullScreen_insertDom();
    ExpandTool_FullScreen_insertFunc();
    ExpandTool_HighestVideoQuality_insertFunc();
    initPkg_ExpandTool_FullScreen_Set();
    initPkg_ExpandTool_HighestVideoQuality_Set();
}

function ExpandTool_FullScreen_insertDom() {
    let a = document.createElement("span");
    // a.className = "extool__bsize";
    a.innerHTML = '<label title="自动网页全屏"><input id="extool__fullscreen" type="checkbox">自动网页全屏</label><label title="自动最高画质"><input id="extool__highestvideoquality" type="checkbox">自动最高画质</label>';
    
    let b = document.getElementsByClassName("extool")[0];
    b.insertBefore(a, b.childNodes[0]);
}


function getFullScreen() {
    return document.getElementById("extool__fullscreen").checked;
}
function ExpandTool_FullScreen_insertFunc() {
    document.getElementById("extool__fullscreen").addEventListener("click", function() {
        saveData_FullScreen();
        if (getFullScreen()) {
            showMessage("刷新页面生效", "success");
        }
    });
}

function saveData_FullScreen() {
	let data = {
		isFullScreen: getFullScreen()
	}
	localStorage.setItem("ExSave_FullScreen", JSON.stringify(data));
}
function initPkg_ExpandTool_FullScreen_Set() {
	// 设置初始化
	let ret = localStorage.getItem("ExSave_FullScreen");
	if (ret != null) {
		let retJson = JSON.parse(ret);
        if (retJson.isFullScreen) {
            document.getElementById("extool__fullscreen").checked = retJson.isFullScreen;
        }
	}
}


function initFullScreen() {
	let ret = localStorage.getItem("ExSave_FullScreen");
	if (ret == null) return;
	let retJson = null;
	try {
		retJson = JSON.parse(ret);
	} catch (e) {
		return;
	}
	if (retJson && retJson.isFullScreen) {
		fullScreen();
	}
}

const DOUYUEX_WFS_ICON_SIGN = "M20 25h6v-6";
const DOUYUEX_WFS_WAIT_MS = 10000;
const DOUYUEX_WFS_VERIFY_MS = 450;

function ExpandTool_isWebFullScreen() {
	if (document.body && document.body.classList.contains("is-fullScreen")) return true;
	return !!document.querySelector(".layout-Main.is-fullScreen, #js-player-main.is-fullScreen, .layout-Player.is-fullScreen");
}

function ExpandTool_fullScreenCandidates() {
	const list = [];
	const seen = new Set();
	const push = (el) => {
		if (el && !seen.has(el)) {
			seen.add(el);
			list.push(el);
		}
	};
	const controlBar = document.querySelector("#js-player-controlbar") || document;
	const iconNodes = Array.prototype.slice.call(controlBar.querySelectorAll(".icon-c8be96, i, button"));
	iconNodes.forEach((el) => {
		const svg = el.querySelector("svg");
		if (svg && String(svg.innerHTML).indexOf(DOUYUEX_WFS_ICON_SIGN) >= 0) push(el);
	});
	push(document.querySelector("div.wfs-2a8e83"));
	const legacyIcons = Array.prototype.slice.call(controlBar.querySelectorAll(".icon-c8be96"));
	if (legacyIcons.length >= 2) push(legacyIcons[legacyIcons.length - 2]);
	return list;
}

function fullScreen() {
	const deadline = Date.now() + DOUYUEX_WFS_WAIT_MS;
	const tried = new Set();
	(function tick() {
		if (ExpandTool_isWebFullScreen()) return;
		if (Date.now() > deadline) return;
		const candidate = ExpandTool_fullScreenCandidates().find((el) => {
			if (!el || tried.has(el)) return false;
			const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
			return !rect || (rect.width > 0 && rect.height > 0);
		});
		if (!candidate) {
			setTimeout(tick, 300);
			return;
		}
		tried.add(candidate);
		try {
			candidate.click();
		} catch (e) {}
		setTimeout(tick, DOUYUEX_WFS_VERIFY_MS);
	})();
}

function getHighestVideoQuality() {
    return document.getElementById("extool__highestvideoquality").checked;
}
function ExpandTool_HighestVideoQuality_insertFunc() {
    document.getElementById("extool__highestvideoquality").addEventListener("click", function() {
        saveData_HighestVideoQuality();
        if (getHighestVideoQuality()) {
            showMessage("刷新页面生效", "success");
        }
    });
}

function saveData_HighestVideoQuality() {
	let data = {
		isHighestVideoQuality: getHighestVideoQuality()
	}
	localStorage.setItem("ExSave_HighestVideoQuality", JSON.stringify(data));
}
function initPkg_ExpandTool_HighestVideoQuality_Set() {
	// 设置初始化
	let ret = localStorage.getItem("ExSave_HighestVideoQuality");
	if (ret != null) {
		let retJson = JSON.parse(ret);
        if (retJson.isHighestVideoQuality) {
            document.getElementById("extool__highestvideoquality").checked = retJson.isHighestVideoQuality;
        }
	}
}

function initHighestVideoQuality() {
	let ret = localStorage.getItem("ExSave_HighestVideoQuality");
	if (ret != null) {
		let retJson = JSON.parse(ret);
        if (retJson.isHighestVideoQuality) {
            highestVideoQuality();
        }
	}
}

function highestVideoQuality() {
    let attempts = 0;
    let openedMenu;
    const timer = setInterval(() => {
        if (++attempts <= 100) {
            selectHighestQuality();
            return;
        }
        clearInterval(timer);
        if (openedMenu?.panel.isConnected && openedMenu.panel.style.display !== "none") {
            openedMenu.button.click();
        }
    }, 1000);

    function selectHighestQuality() {
        const qualityContainer = document.querySelector('[class^="tipItem-"]:has([value^="画质"])')
            || document.querySelector('[class^="tip-"]:has([value^="画质"])');
        if (!qualityContainer) return;

        const panel = qualityContainer.closest('[class^="tip-"]');
        const highestOption = qualityContainer.querySelector('ul > li');
        if (highestOption) {
            clearInterval(timer);
            if (!highestOption.matches('[class^="selected-"], [class*=" selected-"]')) {
                highestOption.click();
            } else if (openedMenu?.panel === panel) {
                openedMenu.button.click();
            }
            return;
        }

        // 新版播放器只在画质菜单展开后渲染档位。
        if (panel?.style.display !== "none" || openedMenu?.panel === panel) return;
        const button = panel.parentElement.querySelector(':scope > [class^="text-"]');
        if (!button) return;

        openedMenu = { panel, button };
        button.click();
        queueMicrotask(selectHighestQuality);
    }
}
