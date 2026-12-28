const ExIcon_url = "data:image/webp;base64,__DOUYUEX_ICON_WEBP__";
const ExIcon_image = `<img class="ex-brand-icon" src="${ExIcon_url}" alt="" width="24" height="24" draggable="false">`;

function initPkg_ExIcon() {
	initPkg_ExIcon_insertDom();
	initPkg_ExIcon_Func();
}
function initPkg_ExIcon_insertDom() {
	let a = document.createElement("div");
	a.className = "ex-icon";
	a.innerHTML = `<a aria-label="DouyuEx-Plus 工具栏" title="DouyuEx-Plus ver.${curVersion}">${ExIcon_image}<i id="ex-icon__tip" class="ex-panel__tip"></i></a>`;
	let b = document.querySelector(".PlayerToolbar-ContentCell .PlayerToolbar-Wealth");
	if (b) {
		b.insertBefore(a, b.childNodes[0]);
	} else {
		a.className += " ToolbarGiftArea-backpack";
		a.style.width = "52px";
		b = document.querySelector(".ToolbarGiftArea-container");
		b.appendChild(a);
	}
}
function initPkg_ExIcon_Func() {
	document.getElementsByClassName("ex-icon")[0].addEventListener("click", showExPanel);
}

function ExIcon_showTip(a) {
	let d = document.getElementById("ex-icon__tip");
	if (a == true) {
		d.style.display = "block";
	} else {
		d.style.display = "none";
	}
}
