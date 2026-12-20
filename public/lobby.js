import { chain, esc, glyph, icon } from './ui.js?v=20261220u';

const $ = selector => document.querySelector(selector);
const copyMark = glyph('M9 8h12v13H9zM6 16H3V3h12v2');
const shareMark = glyph('M12 15V2m-5 5 5-5 5 5M6 10H3v11h18V10h-3');

export function roomCode(text) {
  return /^[a-z0-9]{4}$/i.test(text.trim()) ? text.trim().toUpperCase() : '';
}

// Share only the room address, even if this tab was opened with other parameters.
export function inviteLink(page, code) {
  const url = new URL(page.origin);
  url.pathname = page.pathname;
  url.searchParams.set('room', code);
  return url.href;
}

export function inviteCode(text, page) {
  const code = roomCode(text);
  if (code) return code;
  let url;
  try { url = new URL(text); } catch { return ''; }
  if (url.origin !== page.origin || url.pathname !== page.pathname || url.username || url.password) return '';
  const rooms = url.searchParams.getAll('room');
  return rooms.length === 1 ? roomCode(rooms[0]) : '';
}

export function joinNote(message = '') {
  $('#joinBtn').classList.toggle('primary', !!roomCode($('#joinCode').value));
  $('#joinNote').textContent = message;
  $('#joinCode').setAttribute('aria-invalid', String(!!message));
}

export function setupJoin(join) {
  const input = $('#joinCode');
  const invalid = 'Enter the four letters or numbers from your host, or paste the room link.';
  input.oninput = () => joinNote();
  input.onpaste = event => {
    // Read a whole invite before the four-character input truncates it.
    const text = event.clipboardData?.getData('text/plain');
    if (!text || text.length < 4) return;
    event.preventDefault();
    input.value = inviteCode(text, location);
    joinNote(input.value ? '' : invalid);
  };
  $('#joinSetup').onsubmit = event => {
    event.preventDefault();
    const code = roomCode(input.value);
    if (!code) {
      joinNote(invalid);
      input.focus();
      return;
    }
    join(code);
  };
}

export function limitBots(select, people) {
  for (const option of select.options) option.disabled = people + Number(option.value) > 5;
  select.value = Math.min(Number(select.value), 5 - people);
  return people + Number(select.value);
}

export function setupInvite(room, announce) {
  const url = inviteLink(location, room.code);
  const code = $('#roomCode');
  const link = $('#shareLink');
  const share = $('#shareBtn');
  const note = $('#copyNote');
  const current = () => !$('#screen-lobby').hidden && $('#roomFull').hidden && link.value === url;
  let copied;
  code.textContent = room.code;
  link.value = url;
  share.hidden = typeof navigator.share !== 'function';
  share.innerHTML = shareMark + 'Share';
  function resetCopy() {
    clearTimeout(copied);
    $('#copyCodeLabel').innerHTML = copyMark + 'Copy code';
    $('#copyLinkBtn').innerHTML = chain + 'Copy link';
    link.hidden = true;
    note.textContent = '';
  }
  function selectLink() {
    link.hidden = false;
    link.select();
    note.textContent = 'Copy the selected link to share this room.';
  }
  async function copy(isCode) {
    resetCopy();
    try {
      await navigator.clipboard.writeText(isCode ? room.code : url);
      if (!current()) return;
      $(isCode ? '#copyCodeLabel' : '#copyLinkBtn').innerHTML = icon('check') + 'Copied';
      announce(isCode ? 'Room code copied.' : 'Room link copied.');
      copied = setTimeout(() => { if (current()) resetCopy(); }, 2400);
    } catch {
      if (!current()) return;
      if (!isCode) return selectLink();
      window.getSelection()?.selectAllChildren(code);
      note.textContent = 'Copy the four characters above to share this room.';
    }
  }
  resetCopy();
  $('#copyCodeBtn').onclick = () => copy(true);
  $('#copyLinkBtn').onclick = () => copy(false);
  share.onclick = async () => {
    resetCopy();
    try {
      await navigator.share({ title: 'Guillotine Redux', url });
    } catch (err) {
      if (current() && err.name !== 'AbortError') selectLink();
    }
  };

  // Clear the old table before the first snapshot, including on reconnect.
  $('#memberList').replaceChildren();
  $('#roomCount').textContent = '';
  $('#roomFull').hidden = true;
  $('#copyCodeBtn').disabled = $('#copyCodeLabel').hidden = false;
  $('.invite-actions').hidden = false;
  $('#roomBots').value = '0';
  $('#roomBots').disabled = true;
  $('#roomBots').parentElement.hidden = false;
  $('#startBtn').disabled = true;
  $('#hostControls').hidden = !room.isHost;
  $('#lobbyWaiting').hidden = room.isHost;
  $('#lobbyWaiting').textContent = $('#startHint').textContent = 'Connecting…';
  history.replaceState(null, '', url);
}

export function renderLobby(room, snap) {
  const people = snap.members.length;
  const full = people === 5;
  $('#roomFull').hidden = !full;
  $('.invite-actions').hidden = full;
  $('#copyCodeBtn').disabled = $('#copyCodeLabel').hidden = full;
  if (full) {
    $('#shareLink').hidden = true;
    $('#copyNote').textContent = '';
  }
  $('#memberList').innerHTML = snap.members.map((m, i) =>
    `<li><span class="seat-number" aria-hidden="true">${i + 1}</span><bdi>${esc(m.name)}</bdi>` +
    `${m.isHost ? '<small>Host</small>' : ''}${i === snap.you ? '<small class="self">You</small>' : ''}</li>`
  ).join('');

  // A host chooses bots locally. Guests know only which people have joined.
  if (!room.isHost) {
    $('#roomCount').textContent = `${people} joined`;
    const host = snap.members.find(m => m.isHost);
    $('#lobbyWaiting').textContent = `Waiting for ${host?.name || 'the host'} to start the game.`;
    return;
  }
  const bots = $('#roomBots');
  bots.disabled = full;
  bots.parentElement.hidden = full;
  function update() {
    const seats = limitBots(bots, people);
    $('#roomCount').textContent = `${seats} / 5 seats`;
    $('#startBtn').disabled = seats < 2;
    $('#startHint').textContent = seats < 2 ? 'Invite a friend or add a bot to start.' : `Ready to deal to ${seats} players.`;
  }
  bots.onchange = update;
  update();
}
