function initPkg_ExpandTool_P2P() {
    ExpandTool_P2P_insertDom();
    ExpandTool_P2P_insertFunc();
    initPkg_ExpandTool_P2P_Set();
}

function ExpandTool_P2P_insertDom() {
    let a = document.createElement("span");
    // a.className = "extool__bsize";
    a.innerHTML = '<label title="阻止p2p在后台占用网速，开启后直播画面会在刚进入页面时卡一下"><input id="extool__p2p" type="checkbox">阻止p2p上传</label>';
    
    let b = document.getElementsByClassName("extool")[0];
    b.insertBefore(a, b.childNodes[0]);
}


function getP2P() {
    return document.getElementById("extool__p2p").checked;
}
function ExpandTool_P2P_insertFunc() {
    document.getElementById("extool__p2p").addEventListener("click", function() {
        saveData_P2P();
        if (getP2P()) {
            showMessage("阻止p2p上传成功，刷新页面生效", "success");
        }
    });
}

function saveData_P2P() {
	let data = {
		isKillP2P: getP2P()
	}
	localStorage.setItem("ExSave_P2P", JSON.stringify(data)); // 存储弹幕列表
}
function initPkg_ExpandTool_P2P_Set() {
	// 设置初始化
	let ret = localStorage.getItem("ExSave_P2P");
	if (ret != null) {
		let retJson = JSON.parse(ret);
        if (retJson.isKillP2P) {
            document.getElementById("extool__p2p").checked = retJson.isKillP2P;
        }
	}
}


function initKillP2P() {
	let ret = localStorage.getItem("ExSave_P2P");
	if (ret != null) {
		let retJson = null;
		try {
			retJson = JSON.parse(ret);
		} catch (e) {
			return;
		}
		if (!retJson || typeof retJson !== "object") return;
        if (retJson.isKillP2P) {
            killP2P();
        }
	}
}

function GracefulP2PBlocker_fail(message) {
    const rejected = Promise.reject(new DOMException(message, "NotSupportedError"));
    try { rejected.catch(function () {}); } catch (e) {}
    return rejected;
}

class GracefulP2PBlocker {
    constructor() {
        Object.defineProperties(this, {
            connectionState: { value: "failed", writable: true, enumerable: true, configurable: true },
            iceConnectionState: { value: "failed", writable: true, enumerable: true, configurable: true },
            signalingState: { value: "closed", writable: true, enumerable: true, configurable: true },
            iceGatheringState: { value: "complete", writable: true, enumerable: true, configurable: true },
            localDescription: { value: null, writable: true, enumerable: true, configurable: true },
            remoteDescription: { value: null, writable: true, enumerable: true, configurable: true },
            onicecandidate: { value: null, writable: true, enumerable: true, configurable: true },
            ontrack: { value: null, writable: true, enumerable: true, configurable: true },
            ondatachannel: { value: null, writable: true, enumerable: true, configurable: true },
        });
    }
    createDataChannel() {
        return {
            send: function () {},
            close: function () {},
            addEventListener: function () {},
            removeEventListener: function () {},
            readyState: "closed"
        };
    }
    createOffer() { return GracefulP2PBlocker_fail("WebRTC P2P disabled by user policy"); }
    createAnswer() { return GracefulP2PBlocker_fail("WebRTC P2P disabled by user policy"); }
    setLocalDescription() { return Promise.resolve(); }
    setRemoteDescription() { return Promise.resolve(); }
    addIceCandidate() { return Promise.resolve(); }
    addEventListener() {}
    removeEventListener() {}
    dispatchEvent() { return false; }
    close() {}
    getStats() { return Promise.resolve(new Map()); }
}

function killP2P() {
    let funNameList = [
        'RTCPeerConnection',
        'webkitRTCPeerConnection',
        'mozRTCPeerConnection',
        'msRTCPeerConnection',
    ];
    funNameList.forEach(name => {
        if (typeof unsafeWindow.RTCPeerConnection === "undefined") unsafeWindow.RTCPeerConnection = unsafeWindow[name];
        try {
            if (typeof unsafeWindow[name] !== "undefined" || name === "RTCPeerConnection") {
                unsafeWindow[name] = GracefulP2PBlocker;
            }
        } catch (e) {}
        try {
            if (typeof window[name] !== "undefined" || name === "RTCPeerConnection") {
                window[name] = GracefulP2PBlocker;
            }
        } catch (e) {}
    });
}