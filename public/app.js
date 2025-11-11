// Frontend logic with simple login + localStorage "remember me"
const daysLabels = ['Po','Út','St','Čt','Pá','So','Ne']; // 0..6
let team = null;
let availability = null;
let weekKey = null;
let currentToken = localStorage.getItem('gutlak_token') || null;
let currentUser = localStorage.getItem('gutlak_user') || null;

async function fetchTeam() {
  const res = await fetch('/api/team');
  return res.json();
}
async function fetchAvailability() {
  const res = await fetch('/api/availability');
  return res.json();
}
async function loginRequest(user, password) {
  const res = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user, password })
  });
  return res.json();
}
async function saveAvailability(user, daysArr) {
  const res = await fetch('/api/availability', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': currentToken ? `Bearer ${currentToken}` : ''
    },
    body: JSON.stringify({ user, days: daysArr })
  });
  return res.json();
}

function showAuthUI() {
  const authDiv = document.getElementById('auth');
  authDiv.innerHTML = '';

  if (currentToken && currentUser) {
    const logged = document.createElement('div');
    logged.className = 'small';
    logged.innerHTML = `Přihlášen jako <strong>${currentUser}</strong> &nbsp; <button id="logoutBtn" class="btn smallBtn">Odhlásit</button>`;
    authDiv.appendChild(logged);
    document.getElementById('logoutBtn').addEventListener('click', () => {
      localStorage.removeItem('gutlak_token');
      localStorage.removeItem('gutlak_user');
      currentToken = null;
      currentUser = null;
      showAuthUI();
      render(); // refresh
    });
    return;
  }

  // not logged
  const box = document.createElement('div');
  box.className = 'authBox';
  box.innerHTML = `
    <label>Nick:
      <select id="loginNick"></select>
    </label>
    <label>Heslo:
      <input id="loginPass" type="password" placeholder="heslo" />
    </label>
    <button id="loginBtn" class="btn">Přihlásit (zapamatovat na zařízení)</button>
    <div class="small muted">Heslo: "gutlak" (změňitelné na serveru)</div>
  `;
  authDiv.appendChild(box);

  const select = box.querySelector('#loginNick');
  team.members.forEach(m => {
    const o = document.createElement('option');
    o.value = m.nick;
    o.innerText = `${m.nick} — ${m.role}`;
    select.appendChild(o);
  });

  box.querySelector('#loginBtn').addEventListener('click', async () => {
    const user = select.value;
    const pass = box.querySelector('#loginPass').value;
    const res = await loginRequest(user, pass);
    if (res && res.ok && res.token) {
      currentToken = res.token;
      currentUser = res.user;
      localStorage.setItem('gutlak_token', currentToken);
      localStorage.setItem('gutlak_user', currentUser);
      showAuthUI();
      render();
    } else {
      alert('Přihlášení se nezdařilo: ' + (res.error || JSON.stringify(res)));
    }
  });
}

function createMemberRow(member, currentDays) {
  const wrapper = document.createElement('div');
  wrapper.className = 'member';
  const meta = document.createElement('div');
  meta.className = 'meta';
  meta.innerHTML = `<strong>${member.nick}</strong> <div class="roles">${member.role}</div>`;

  const daysDiv = document.createElement('div');
  daysDiv.className = 'days';
  const inputs = [];

  for (let i=0;i<7;i++) {
    const d = document.createElement('label');
    d.className = 'day';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = !!currentDays[i];
    cb.dataset.day = i;
    inputs.push(cb);
    const lbl = document.createElement('div');
    lbl.innerText = daysLabels[i];
    d.appendChild(cb);
    d.appendChild(lbl);
    daysDiv.appendChild(d);
  }

  const btn = document.createElement('button');
  btn.className = 'btn';
  btn.innerText = 'Uložit';
  // only allow saving for this member if logged in as them
  if (!currentUser || currentUser !== member.nick) {
    btn.disabled = true;
    btn.title = 'Můžete upravovat pouze svou vlastní dostupnost (přihlaste se)';
  } else {
    btn.onclick = async () => {
      btn.disabled = true;
      const arr = inputs.map(i => i.checked ? 1 : 0);
      const res = await saveAvailability(member.nick, arr);
      if (res && res.ok) {
        btn.innerText = 'Uloženo';
        setTimeout(() => btn.innerText = 'Uložit', 1200);
      } else {
        alert('Chyba při ukládání: ' + (res.error || JSON.stringify(res)));
      }
      btn.disabled = false;
    };
  }

  wrapper.appendChild(meta);
  wrapper.appendChild(daysDiv);
  wrapper.appendChild(btn);
  return wrapper;
}

async function render() {
  const teamRes = await fetchTeam();
  team = teamRes.team;
  showAuthUI();

  const avRes = await fetchAvailability();
  availability = avRes.availability;
  weekKey = avRes.weekKey;

  const weekInfo = document.getElementById('weekInfo');
  weekInfo.innerText = `Týden: ${weekKey}`;

  const membersDiv = document.getElementById('members');
  membersDiv.innerHTML = '';
  team.members.forEach(m => {
    const days = availability[m.nick] || [0,0,0,0,0,0,0];
    membersDiv.appendChild(createMemberRow(m, days));
  });
}

document.getElementById('refreshBtn').addEventListener('click', render);

(async function init() {
  // Try to fetch team first (needed for login UI)
  const teamRes = await fetchTeam();
  team = teamRes.team;
  showAuthUI();
  render();
})();