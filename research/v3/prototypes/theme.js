export function installTheme() {
  const root = document.documentElement;
  const button = document.querySelector('#theme');
  const media = matchMedia('(prefers-color-scheme: dark)');
  const current = () => localStorage.getItem('pin-v3-theme') || (media.matches ? 'dark' : 'light');
  function render() {
    root.dataset.theme = current();
    const dark = current() === 'dark';
    button.textContent = dark ? '☀' : '◐';
    button.setAttribute('aria-label', dark ? 'Use light appearance' : 'Use dark appearance');
  }
  button.addEventListener('click', () => {
    localStorage.setItem('pin-v3-theme', current() === 'dark' ? 'light' : 'dark');
    render();
  });
  media.addEventListener('change', render);
  render();
}
