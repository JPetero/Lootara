"use client";
// Sends a glowing gem from the clicked element into the cart icon.
export function flyToCart(fromEl, hue = 160) {
  const cart = document.querySelector(".cart-btn");
  if (!fromEl || !cart || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const a = fromEl.getBoundingClientRect();
  const b = cart.getBoundingClientRect();
  const dot = document.createElement("div");
  dot.className = "fly-gem";
  dot.style.setProperty("--h", hue);
  dot.style.left = `${a.left + a.width / 2 - 14}px`;
  dot.style.top = `${a.top + a.height / 2 - 14}px`;
  document.body.appendChild(dot);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  dot.animate(
    [
      { transform: "translate(0,0) rotate(45deg) scale(1)", opacity: 1 },
      { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 120}px) rotate(225deg) scale(1.4)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${dx}px, ${dy}px) rotate(405deg) scale(.3)`, opacity: 0.2 },
    ],
    { duration: 800, easing: "cubic-bezier(.5,0,.3,1)" },
  ).onfinish = () => dot.remove();
}
