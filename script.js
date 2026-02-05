const API_BASE = '';

const authDialog = document.getElementById('authDialog');
const authTrigger = document.getElementById('authTrigger');
const startNow = document.getElementById('startNow');
const cancelDialog = document.getElementById('cancelDialog');
const cancelDialog2 = document.getElementById('cancelDialog2');

const showLogin = document.getElementById('showLogin');
const showRegister = document.getElementById('showRegister');
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const loginMessage = document.getElementById('loginMessage');
const registerMessage = document.getElementById('registerMessage');

const dashboard = document.getElementById('dashboard');
const guestHint = document.getElementById('guestHint');
const welcomeMessage = document.getElementById('welcomeMessage');
const logoutBtn = document.getElementById('logoutBtn');

const slides = Array.from(document.querySelectorAll('.slide'));
const prevSlideBtn = document.getElementById('prevSlide');
const nextSlideBtn = document.getElementById('nextSlide');
const slideDots = document.getElementById('slideDots');

const cursorSpotlight = document.getElementById('cursorSpotlight');
const revealElements = Array.from(document.querySelectorAll('.reveal'));
const commandTrigger = document.getElementById('commandTrigger');
const commandPalette = document.getElementById('commandPalette');
const commandInput = document.getElementById('commandInput');
const commandList = document.getElementById('commandList');

let activeSlideIndex = 0;
let autoplayTimer;
let themeTimer;

function applyTimeTheme() {
  const hour = new Date().getHours();
  const theme = hour >= 8 && hour < 20 ? 'light' : 'dark';
  document.body.setAttribute('data-theme', theme);
}

function startThemeWatcher() {
  applyTimeTheme();
  clearInterval(themeTimer);
  themeTimer = setInterval(applyTimeTheme, 60000);
}

function getToken() {
  return localStorage.getItem('qaPulseToken');
}

function setToken(token) {
  localStorage.setItem('qaPulseToken', token);
}

function clearToken() {
  localStorage.removeItem('qaPulseToken');
}

async function fetchProfile() {
  const token = getToken();
  if (!token) return null;

  const res = await fetch(`${API_BASE}/api/profile`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.user;
}

function renderDashboard(user) {
  if (!user) {
    dashboard.classList.add('hidden');
    guestHint.classList.remove('hidden');
    authTrigger.textContent = 'Увійти';
    return;
  }

  dashboard.classList.remove('hidden');
  guestHint.classList.add('hidden');
  welcomeMessage.textContent = `Вітаємо, ${user.firstName} ${user.lastName}!`;
  authTrigger.textContent = 'Кабінет';
}

function openLoginTab() {
  loginForm.classList.remove('hidden');
  registerForm.classList.add('hidden');
  showLogin.classList.add('active');
  showRegister.classList.remove('active');
}

function openRegisterTab() {
  registerForm.classList.remove('hidden');
  loginForm.classList.add('hidden');
  showRegister.classList.add('active');
  showLogin.classList.remove('active');
}

function renderSlides() {
  slides.forEach((slide, index) => slide.classList.toggle('active', index === activeSlideIndex));
  slideDots.querySelectorAll('button').forEach((dot, index) => dot.classList.toggle('active', index === activeSlideIndex));
}

function goToSlide(index) {
  activeSlideIndex = (index + slides.length) % slides.length;
  renderSlides();
}

function startAutoplay() {
  clearInterval(autoplayTimer);
  autoplayTimer = setInterval(() => goToSlide(activeSlideIndex + 1), 4200);
}

function initSlider() {
  slides.forEach((_, index) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.addEventListener('click', () => {
      goToSlide(index);
      startAutoplay();
    });
    slideDots.append(dot);
  });

  prevSlideBtn.addEventListener('click', () => {
    goToSlide(activeSlideIndex - 1);
    startAutoplay();
  });

  nextSlideBtn.addEventListener('click', () => {
    goToSlide(activeSlideIndex + 1);
    startAutoplay();
  });

  renderSlides();
  startAutoplay();
}

authTrigger.addEventListener('click', async () => {
  const user = await fetchProfile();
  if (user) {
    renderDashboard(user);
    document.getElementById('cabinet').scrollIntoView({ behavior: 'smooth' });
    return;
  }
  authDialog.showModal();
});

startNow.addEventListener('click', () => authDialog.showModal());
cancelDialog.addEventListener('click', () => authDialog.close());
cancelDialog2.addEventListener('click', () => authDialog.close());
showLogin.addEventListener('click', openLoginTab);
showRegister.addEventListener('click', openRegisterTab);

registerForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  registerMessage.textContent = '';

  const payload = {
    firstName: document.getElementById('firstName').value.trim(),
    lastName: document.getElementById('lastName').value.trim(),
    email: document.getElementById('registerEmail').value.trim(),
    phone: document.getElementById('phone').value.trim(),
    password: document.getElementById('registerPassword').value,
    confirmPassword: document.getElementById('confirmPassword').value,
  };

  if (payload.password !== payload.confirmPassword) {
    registerMessage.textContent = 'Паролі не співпадають.';
    return;
  }

  const res = await fetch(`${API_BASE}/api/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await res.json();
  registerMessage.textContent = data.message;
  if (res.ok) {
    registerForm.reset();
    openLoginTab();
  }
});

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  loginMessage.textContent = '';

  const payload = {
    email: document.getElementById('loginEmail').value.trim(),
    password: document.getElementById('loginPassword').value,
  };

  const res = await fetch(`${API_BASE}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await res.json();
  if (!res.ok) {
    loginMessage.textContent = data.message;
    return;
  }

  setToken(data.token);
  renderDashboard(data.user);
  animateMetrics();
  authDialog.close();
  document.getElementById('cabinet').scrollIntoView({ behavior: 'smooth' });
});

logoutBtn.addEventListener('click', () => {
  clearToken();
  renderDashboard(null);
});

function animateMetrics() {
  const metrics = Array.from(document.querySelectorAll('.metric'));
  metrics.forEach((metric) => {
    const target = Number(metric.dataset.target || 0);
    const decimals = Number(metric.dataset.decimals || 0);
    const suffix = metric.dataset.suffix || '';
    const duration = 1100;
    const start = performance.now();

    function tick(now) {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - (1 - progress) ** 3;
      const value = target * eased;
      const text = decimals ? value.toFixed(decimals) : Math.round(value).toString();
      metric.textContent = `${text}${suffix}`;
      if (progress < 1) requestAnimationFrame(tick);
    }

    requestAnimationFrame(tick);
  });
}

function initReveal() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15 });

  revealElements.forEach((el) => observer.observe(el));
}

function initSpotlight() {
  if (!cursorSpotlight) return;
  window.addEventListener('mousemove', (event) => {
    cursorSpotlight.style.left = `${event.clientX}px`;
    cursorSpotlight.style.top = `${event.clientY}px`;
  });
}

function initCommandPalette() {
  if (!commandTrigger || !commandPalette) return;

  const commands = [
    { label: 'Головний блок', selector: '.hero' },
    { label: 'Програми навчання', selector: '#programs' },
    { label: 'Слайди', selector: '#showcase' },
    { label: 'AI Lab', selector: '#ai-lab' },
    { label: 'Особистий кабінет', selector: '#cabinet' },
    { label: 'Реєстрація / Вхід', action: () => authDialog.showModal() },
  ];

  const renderCommands = (query = '') => {
    commandList.innerHTML = '';
    const filtered = commands.filter((cmd) => cmd.label.toLowerCase().includes(query.toLowerCase()));
    filtered.forEach((cmd, idx) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = `command-item ${idx === 0 ? 'active' : ''}`;
      item.textContent = cmd.label;
      item.addEventListener('click', () => {
        if (cmd.action) cmd.action();
        if (cmd.selector) document.querySelector(cmd.selector)?.scrollIntoView({ behavior: 'smooth' });
        commandPalette.close();
      });
      commandList.append(item);
    });
  };

  const openPalette = () => {
    renderCommands();
    commandPalette.showModal();
    commandInput.value = '';
    setTimeout(() => commandInput.focus(), 10);
  };

  commandTrigger.addEventListener('click', openPalette);

  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (commandPalette.open) {
        commandPalette.close();
      } else {
        openPalette();
      }
    }
  });

  commandInput.addEventListener('input', () => renderCommands(commandInput.value));
}

(async () => {
  startThemeWatcher();
  initSlider();
  const user = await fetchProfile();
  renderDashboard(user);
  if (user) animateMetrics();
  initReveal();
  initSpotlight();
  initCommandPalette();
})();
