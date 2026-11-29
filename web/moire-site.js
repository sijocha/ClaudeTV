// Cercle de moirage du logo : deux réseaux d'anneaux concentriques (comme web/js/brand.js).
document.querySelectorAll('.mark .mm-a, .mark .mm-b').forEach((g) => {
  for (let r = 3; r <= 90; r += 5.2) {
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c.setAttribute('cx', 70);
    c.setAttribute('cy', 70);
    c.setAttribute('r', r);
    g.appendChild(c);
  }
});
