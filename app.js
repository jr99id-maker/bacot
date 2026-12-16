let defaultConfig = {
            apiKey: "AIzaSyBRLHfdDguQoZjJZ1Uca7uR7t2NfMU30nQ",
            authDomain: "chat-ce031.firebaseapp.com",
            projectId: "chat-ce031",
            storageBucket: "chat-ce031.firebasestorage.app",
            messagingSenderId: "2844690507",
            appId: "1:2844690507:web:f48100419452d82208a5ce",
            measurementId: "G-F347P0E54J"
        };

        let app, db, auth, currentUser = null;
        let currentRoomId = null;
        let currentRoomData = null;
        let unsubscribeMessages = null;
        let unsubscribeRooms = null;
        let memoryStorage = {};

        function safeGetItem(key) {
            try { return localStorage.getItem(key); } catch (e) { return memoryStorage[key] || null; }
        }

        function safeSetItem(key, value) {
            memoryStorage[key] = value;
            try { localStorage.setItem(key, value); } catch (e) {}
        }

        function updateConnectionStatus(isOnline) {
            let badge = document.getElementById('connectionStatus');
            if (!badge) return;
            if (isOnline) {
                badge.textContent = 'Online · Firebase';
                badge.className = 'text-[11px] font-medium px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200';
            } else {
                badge.textContent = 'Lokal (HP ini)';
                badge.className = 'text-[11px] font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-600';
            }
        }

        function getConfig() { return defaultConfig; }

        async function initApp() {
            let cfg = getConfig();
            if (!window.firebaseApp) {
                setTimeout(initApp, 500);
                return;
            }

            try {
javascript
                app = firebase.initializeApp(cfg);
                db = firebase.firestore(app);
                auth = firebase.auth(app);
                
                auth.onAuthStateChanged((user) => {
                    if (user) {
                        currentUser = user;
                        document.getElementById('userProfile').classList.remove('hidden');
                        document.getElementById('userName').textContent = user.displayName || user.email || 'Anonym';
                        if (user.photoURL) document.getElementById('userAvatar').src = user.photoURL;
                        document.getElementById('loginView').classList.add('hidden');
                        document.getElementById('roomListView').classList.remove('hidden');
                        loadRooms();
                        updateConnectionStatus(true);
                    } else {
                        currentUser = null;
                        document.getElementById('userProfile').classList.add('hidden');
                        document.getElementById('loginView').classList.remove('hidden');
                        document.getElementById('roomListView').classList.add('hidden');
                        document.getElementById('chatView').classList.add('hidden');
                        updateConnectionStatus(false);
                    }
                });
            } catch (e) {
                console.error("Gagal inisialisasi Firebase:", e);
                updateConnectionStatus(false);
            }
        }

        async function loginWithGoogle() {
            try {
                let provider = new firebase.auth.GoogleAuthProvider();
                await auth.signInWithPopup(provider);
            } catch (e) {
                alert("Gagal login: " + e.message);
            }
        }

        async function logout() {
            try {
                await auth.signOut();
            } catch (e) {
                console.error(e);
            }
        }

        function openCreateRoomModal() {
            document.getElementById('createRoomModal').classList.remove('hidden');
            document.getElementById('roomNameInput').focus();
        }

        function closeCreateRoomModal() {
            document.getElementById('createRoomModal').classList.add('hidden');
            document.getElementById('roomNameInput').value = '';
        }

        async function createRoom(event) {
            event.preventDefault();
            let roomName = document.getElementById('roomNameInput').value.trim();
            if (!roomName || !currentUser) return;

            try {
                await db.collection('rooms').add({
                    name: roomName,
                    createdBy: currentUser.uid,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp()
                });
                closeCreateRoomModal();
                loadRooms();
            } catch (e) {
                alert("Gagal membuat room: " + e.message);
            }
        }

        function loadRooms() {
            let container = document.getElementById('roomsContainer');
            if (!container) return;

            if (unsubscribeRooms) unsubscribeRooms();

            unsubscribeRooms = db.collection('rooms').orderBy('createdAt', 'desc').onSnapshot((snapshot) => {
                container.innerHTML = '';
                if (snapshot.empty) {
                    container.innerHTML = '<p class="text-xs text-slate-400 text-center py-4">Belum ada room. Yuk buat room baru!</p>';
                    return;
                }

                snapshot.forEach((doc) => {
                    let room = doc.data();
                    let div = document.createElement('div');
                    div.className = 'flex justify-between items-center p-3.5 bg-slate-50 hover:bg-slate-100/80 border border-slate-100 rounded-xl transition cursor-pointer';
                    div.onclick = () => joinRoom(doc.id, room.name);
                    div.innerHTML = `
                        <div class="flex items-center space-x-3">
                            <div class="w-9 h-9 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center font-bold text-sm">#</div>
                            <div>
                                <h4 class="font-bold text-xs text-slate-800">${room.name}</h4>
                                <p class="text-[10px] text-slate-400">Klik untuk gabung</p>
                            </div>
                        </div>
                        <span class="text-xs bg-white border border-slate-200 text-slate-600 px-3 py-1.5 rounded-lg font-medium">Gabung →</span>
                    `;
                    container.appendChild(div);
                });
            }, (error) => {
                console.error("Gagal memuat room:", error);
                container.innerHTML = '<p class="text-xs text-red-400 text-center py-4">Gagal memuat daftar room.</p>';
            });
        }

        function joinRoom(roomId, roomName) {
            currentRoomId = roomId;
            currentRoomData = { name: roomName };
            document.getElementById('roomListView').classList.add('hidden');
            document.getElementById('chatView').classList.remove('hidden');
            document.getElementById('currentRoomTitle').textContent = roomName;
            loadMessages();
        }

        function leaveRoom() {
            if (unsubscribeMessages) unsubscribeMessages();
            currentRoomId = null;
            currentRoomData = null;
            document.getElementById('chatView').classList.add('hidden');
            document.getElementById('roomListView').classList.remove('hidden');
        }

        function loadMessages() {
            let msgContainer = document.getElementById('chatMessages');
            if (!msgContainer || !currentRoomId) return;

            if (unsubscribeMessages) unsubscribeMessages();

            unsubscribeMessages = db.collection('rooms').doc(currentRoomId).collection('messages')
                .orderBy('createdAt', 'asc')
                .onSnapshot((snapshot) => {
                    msgContainer.innerHTML = '';
                    if (snapshot.empty) {
                        msgContainer.innerHTML = '<p class="text-xs text-slate-400 text-center py-4">Belum ada pesan. Yuk mulai ngobrol!</p>';
                        return;
                    }

                    snapshot.forEach((doc) => {
                        let msg = doc.data();
                        let isMe = currentUser && msg.uid === currentUser.uid;
                        let div = document.createElement('div');
                        div.className = `flex flex-col ${isMe ? 'items-end' : 'items-start'}`;
                        
                        let timeStr = '';
                        if (msg.createdAt) {
                            let date = msg.createdAt.toDate();
                            timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                        }

                        div.innerHTML = `
                            <span class="text-[10px] text-slate-400 mb-1 px-1">${msg.userName || 'Anonym'}</span>
                            <div class="max-w-[75%] px-4 py-2.5 rounded-2xl text-sm ${isMe ? 'bg-orange-500 text-white rounded-br-none' : 'bg-slate-100 text-slate-800 rounded-bl-none'}">
                                ${escapeHtml(msg.text)}
                            </div>
                            <span class="text-[9px] text-slate-300 mt-1 px-1">${timeStr}</span>
                        `;
                        msgContainer.appendChild(div);
                    });
                    msgContainer.scrollTop = msgContainer.scrollHeight;
                });
        }

        async function sendMessage(event) {
            event.preventDefault();
            let input = document.getElementById('messageInput');
            let text = input.value.trim();
            if (!text || !currentRoomId || !currentUser) return;

            try {
                input.value = '';
                await db.collection('rooms').doc(currentRoomId).collection('messages').add({
                    text: text,
                    uid: currentUser.uid,
                    userName: currentUser.displayName || 'Anonym',
                    createdAt: firebase.firestore.FieldValue.serverTimestamp()
                });
            } catch (e) {
                alert("Gagal mengirim pesan: " + e.message);
            }
        }

        function inviteToRoom() {
            if (!currentRoomId) return;
            let url = window.location.href.split('?')[0] + '?room=' + currentRoomId;
            navigator.clipboard.writeText(url).then(() => {
                alert("Link room berhasil disalin ke clipboard!");
            }).catch(() => {
                prompt("Salin link room ini:", url);
            });
        }

        function escapeHtml(text) {
            let map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
            return text.replace(/[&<>"']/g, function(m) { return map[m]; });
        }

        window.onload = initApp;