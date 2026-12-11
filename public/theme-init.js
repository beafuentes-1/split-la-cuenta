;(() => {
  try {
    const saved = localStorage.getItem('split-la-cuenta-theme')
    const dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', dark ? '#0f1311' : '#f5f0e5')
  } catch {
    // Ignore storage errors in restricted environments
  }
})()
