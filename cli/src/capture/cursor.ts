/**
 * Script injected into every page: a visible cursor that follows the real mouse through a CSS
 * transition, so one mouse move gives a smooth glide in the recording, and a ring on click.
 * Colours come from the theme accent; `ms` is the glide duration.
 */
export function cursorScript(accent: string, ms: number): string {
  return `(() => {
  const mount = () => {
    if (document.getElementById("__appreel_cursor")) return;
    const style = document.createElement("style");
    style.textContent = "#__appreel_cursor{box-sizing:border-box;position:fixed;left:-13px;top:-13px;z-index:2147483647;width:26px;height:26px;border-radius:50%;background:rgba(20,20,20,.25);border:2px solid #fff;box-shadow:0 2px 10px rgba(0,0,0,.35);pointer-events:none;transform:translate3d(-200px,-200px,0);transition:transform ${ms}ms cubic-bezier(.22,.61,.36,1),background .15s,box-shadow .15s}#__appreel_cursor.down{background:${accent}99;box-shadow:0 0 0 9px ${accent}33}";
    document.documentElement.appendChild(style);
    const el = document.createElement("div");
    el.id = "__appreel_cursor";
    document.documentElement.appendChild(el);
    addEventListener("mousemove", (e) => { el.style.transform = "translate3d(" + e.clientX + "px," + e.clientY + "px,0)"; }, true);
    addEventListener("mousedown", () => el.classList.add("down"), true);
    addEventListener("mouseup", () => setTimeout(() => el.classList.remove("down"), 180), true);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})();`;
}
