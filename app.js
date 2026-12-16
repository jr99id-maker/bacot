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
                let { initializeApp, getFirestore, getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signOut, onAuthStateChanged } = window.firebaseApp;
                
                app = initializeApp(cfg);
                db = getFirestore(app);
                auth = getAuth(app);
                updateConnectionStatus(true);

                getRedirectResult(auth).catch((e) => { console.error("Redirect Error:", e); });

                window.loginWithGoogle = async function() {
                    let provider = new GoogleAuthProvider();
                    try {
                        await signInWithPopup(auth, provider);
                    } catch(e) {
                        try { await signInWithRedirect(auth, provider); } catch(err) { alert("Gagal Login Google: " + err.message); }
                    }
                };

                window.logout = async function() {
                    try { await signOut(auth); } catch(e) {}
                };

                onAuthStateChanged(auth, (user) => {
                    currentUser = user;
                    let userSection = document.getElementById('userSection');
                    let loginView = document.getElementById('loginView');
                    let roomListView = document.getElementById('roomListView');
                    let chatView = document.getElementById('chatView');

                    if (user) {
                        userSection.innerHTML = `
                            <div class="flex items-center space-x-2">
                                <img src="${user.photoURL || 'https://via.placeholder.com/150'}" class="w-8 h-8 rounded-full border border-slate-200">
                                <span class="text-xs font-semibold text-slate-700 hidden sm:inline">${user.displayName}</span>
                                <button onclick="logout()" class="text-xs bg-red-50 text-red-600 px-3 py-1.5 rounded-lg hover:bg-red-100 transition">Keluar</button>
                            </div>
                        `;
                        loginView.classList.add('hidden');
                        if (!currentRoomId) {
                            roomListView.classList.remove('hidden');
                            chatView.classList.add('hidden');
                            loadRooms();
                        }
                    } else {
                        userSection.innerHTML = '';
                        loginView.classList.remove('hidden');
                        roomListView.classList.add('hidden');
                        chatView.classList.add('hidden');
                        if (unsubscribeMessages) unsubscribeMessages();
                        if (unsubscribeRooms) unsubscribeRooms();
                    }
                });

            } catch(e) {
                console.error("Gagal inisialisasi Firebase:", e);
                updateConnectionStatus(false);
            }
        }

        function loadRooms() {
            let { collection, onSnapshot } = window.firebaseApp;
            if (unsubscribeRooms) unsubscribeRooms();
            unsubscribeRooms = onSnapshot(collection(db, "rooms"), (snapshot) => {
                let docs = [];
                snapshot.forEach(docSnap => {
                    docs.push({ id: docSnap.id, ...docSnap.data() });
                });
                renderRoomsList(docs);
                updateConnectionStatus(true);
            }, (err) => {
                console.error("Firestore rooms error:", err);
                updateConnectionStatus(false);
            });
        }

        function renderRoomsList(rooms) {
            let container = document.getElementById('roomsContainer');
            if (!rooms || rooms.length === 0) {
                container.innerHTML = `<div class="text-center text-slate-400 text-sm py-10">Belum ada room. Yuk buat room pertama!</div>`;
                return;
            }
            let html = '';
            rooms.forEach(r => {
                html += `
                    <div onclick="enterRoom('${r.id}', '${escapeHtml(r.name)}')" class="p-4 bg-slate-50 hover:bg-orange-50 border border-slate-200 hover:border-orange-200 rounded-2xl cursor-pointer transition flex justify-between items-center">
                        <div>
                            <div class="font-bold text-slate-900 text-sm mb-0.5">${escapeHtml(r.name)}</div>
                            <div class="text-[11px] text-slate-500">Dibuat oleh: ${escapeHtml(r.creatorName || 'Anonim')}</div>
                        </div>
                        <span class="text-xs bg-orange-100 text-orange-600 font-medium px-3 py-1.5 rounded-xl">Masuk →</span>
                    </div>
                `;
            });
            container.innerHTML = html;
        }

        window.openCreateRoomModal = function() {
            if (!currentUser) return;
            document.getElementById('createRoomModal').classList.remove('hidden');
        }

        window.closeCreateRoomModal = function() {
            document.getElementById('createRoomModal').classList.add('hidden');
            document.getElementById('roomNameInput').value = '';
        }

        window.createRoom = async function(e) {
            e.preventDefault();
            if (!currentUser) return;
            let nameInput = document.getElementById('roomNameInput');
            let roomName = nameInput.value.trim();
            if (!roomName) return;

            try {
                let { collection, getDocs, query, where, addDoc } = window.firebaseApp;
                // Cek jumlah room yang sudah dibuat user ini
                let q = query(collection(db, "rooms"), where("creatorUid", "==", currentUser.uid));
                let snapshot = await getDocs(q);
                if (snapshot.size >= 2) {
                    alert("Maaf, setiap akun maksimal hanya dapat membuat 2 room obrolan!");
                    return;
                }

                await addDoc(collection(db, "rooms"), {
                    name: roomName,
                    creatorUid: currentUser.uid,
                    creatorName: currentUser.displayName,
                    createdAt: Date.now()
                });

                closeCreateRoomModal();
                loadRooms();
            } catch(err) {
                alert("Gagal membuat room: " + err.message);
            }
        }

        window.enterRoom = function(roomId, roomName) {
            currentRoomId = roomId;
            document.getElementById('currentRoomTitle').textContent = roomName;
            document.getElementById('roomListView').classList.add('hidden');
            document.getElementById('chatView').classList.remove('hidden');
            loadMessages(roomId);
        }

        window.backToRoomList = function() {
            currentRoomId = null;
            if (unsubscribeMessages) unsubscribeMessages();
            document.getElementById('chatView').classList.add('hidden');
            document.getElementById('roomListView').classList.remove('hidden');
            loadRooms();
        }

        window.sendMessage = async function(e) {
            e.preventDefault();
            if (!currentUser || !currentRoomId) return;
            let input = document.getElementById('messageInput');
            let text = input.value.trim();
            if (!text) return;

            try {
                let { collection, addDoc } = window.firebaseApp;
                await addDoc(collection(db, "rooms", currentRoomId, "messages"), {
                    text: text,
                    uid: currentUser.uid,
                    name: currentUser.displayName,
                    photo: currentUser.photoURL || '',
                    createdAt: Date.now()
                });
                input.value = '';
            } catch(e) {
                alert("Gagal kirim pesan: " + e.message);
            }
        };

        function renderMessagesList(docs) {
            let msgContainer = document.getElementById('chatMessages');
            let html = '';
            if (!docs || docs.length === 0) {
                msgContainer.innerHTML = `<div class="text-center text-slate-400 text-sm py-10">Belum ada bacotan di room ini. Mulai ngobrol yuk!</div>`;
                return;
            }

            docs.forEach(m => {
                let isMe = currentUser && m.uid === currentUser.uid;
                html += `
                    <div class="flex items-start space-x-3 ${isMe ? 'flex-row-reverse space-x-reverse' : ''}">
                        <img src="${m.photo || 'https://via.placeholder.com/150'}" class="w-8 h-8 rounded-full border border-slate-200 mt-1 shrink-0">
                        <div class="max-w-[75%] sm:max-w-[70%] ${isMe ? 'bg-orange-500 text-white rounded-2xl rounded-tr-none' : 'bg-slate-100 text-slate-800 rounded-2xl rounded-tl-none'} px-4 py-2.5 shadow-sm">
                            <div class="text-[10px] opacity-75 mb-0.5 font-medium">${m.name || 'Anonim'}</div>
                            <div class="text-sm break-words">${escapeHtml(m.text)}</div>
                        </div>
                    </div>
                `;
            });
            msgContainer.innerHTML = html;
            msgContainer.scrollTop = msgContainer.scrollHeight;
        }

        function loadMessages(roomId) {
            let { collection, onSnapshot } = window.firebaseApp;
            if (unsubscribeMessages) unsubscribeMessages();
            unsubscribeMessages = onSnapshot(collection(db, "rooms", roomId, "messages"), (snapshot) => {
                let docs = [];
                snapshot.forEach(docSnap => {
                    docs.push({ id: docSnap.id, ...docSnap.data() });
                });
                docs.sort((a, b) => a.createdAt - b.createdAt);
                updateConnectionStatus(true);
                renderMessagesList(docs);
            }, (err) => {
                console.error("Firestore messages error:", err);
                updateConnectionStatus(false);
            });
        }

        function escapeHtml(text) {
            let map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
            return text.replace(/[&<>"']/g, function(m) { return map[m]; });
        }

        window.onload = initApp;