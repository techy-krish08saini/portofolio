/*
 * Background music: the official upload, played through YouTube's own embedded player.
 * Nothing is hosted here. Browsers only allow sound after a click, so this is started
 * from the countdown's "Start the countdown" button (never from "Start without sound").
 * YouTube asks that its player stays visible at 200px or more, so it sits in a small card
 * that can be closed (which pauses it) and reopened.
 */
const ID = "JuSsvM8B4Jc";
let frame = null;

const send = (func) => frame?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args: [] }), "https://www.youtube-nocookie.com");

export function startMusic() {
  const box = document.getElementById("music"), slot = document.getElementById("musicFrame");
  const close = document.getElementById("musicX"), open = document.getElementById("musicOpen");
  if (!box || !slot || !close || !open || frame) return;
  frame = document.createElement("iframe");
  frame.src = `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&loop=1&playlist=${ID}&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;
  frame.title = "Cornfield Chase by Hans Zimmer, from the Interstellar soundtrack";
  frame.allow = "autoplay; encrypted-media";
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  slot.append(frame);
  box.hidden = false;
  close.onclick = () => { send("pauseVideo"); box.hidden = true; open.hidden = false; };
  open.onclick = () => { box.hidden = false; open.hidden = true; send("playVideo"); };
}
