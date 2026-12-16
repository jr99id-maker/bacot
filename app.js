// Konfigurasi Firebase (Dummy / Placeholder aman)
        const firebaseConfig = {
            apiKey: "AIzaSyDummyKeyForSandboxEnvironmentOnly12345",
            authDomain: "ngeba-chat.firebaseapp.com",
            projectId: "ngeba-chat",
            storageBucket: "ngeba-chat.appspot.com",
            messagingSenderId: "1234567890",
            appId: "1:1234567890:web:abcdef"
        };

        let app, db, auth, currentUser = null;
        let currentRoomId = null;
        let unsubscribeMessages = null;

        window.addEventListener('DOMContentLoaded', () => {
            try {
                app = window.firebaseApp.initializeApp(firebaseConfig);
                db = window.firebaseApp.getFirestore(app);
                auth = window.firebaseApp.getAuth(app);

                window.firebaseApp.onAuthStateChanged(auth, (user) => {
                    if (user) {
                        currentUser = user;
                        showRoomList();
                        renderAuthHeader();
                    } else {
                        currentUser = null;
                        showLogin();
                        renderAuthHeader();
                    }
                });
            } catch (e) {
                console.log("Firebase initialized in mock/fallback mode or waiting for config:", e);
                // Fallback untuk tampilan demo lokal jika belum ada config valid
                showLogin();
                renderAuthHeader();
            }
        });

        function renderAuthHeader() {
            const authHeader = document.getElementById('authHeader');
            if (currentUser) {
                authHeader.innerHTML = `
                    <div class="flex items-center space-x-2">
                        <img src="${currentUser.photoURL || 'https://via.placeholder.com/32'}" alt="Avatar" class="w-8 h-8 rounded-full object-cover border border-slate-200">
                        <span class="text-xs font-medium text-slate-700 hidden sm:inline">${currentUser.displayName || 'User'}</span>
                        <button onclick="logout()" class="text-xs text-slate-400 hover:text-red-500 font-medium px-2 py-1 transition">Keluar</button>
                    </div>
                `;
            } else {
                authHeader.innerHTML = '';
            }
        }

        async function loginWithGoogle() {
            try {
                const provider = new window.firebaseApp.GoogleAuthProvider();
                await window.firebaseApp.signInWithPopup(auth, provider);
            } catch (error) {
                console.log("Login popup dibatalkan atau simulasi mode lokal:", error);
                // Mode simulasi lokal jika gagal connect API
                currentUser = {
                    uid: "local-user-123",
                    displayName: "Pengguna Tamu",
                    photoURL: "https://api.dicebear.com/7.x/avataaars/svg?seed=Tamu"
                };
                showRoomList();
                renderAuthHeader();
            }
        }

        async function logout() {
            try {
                await window.firebaseApp.signOut(auth);
            } catch (e) {
                currentUser = null;
                showLogin();
                renderAuthHeader();
            }
        }

        function showLogin() {
            document.getElementById('loginView').classList.remove('hidden');
            document.getElementById('roomListView').classList.add('hidden');
            document.getElementById('chatRoomView').classList.add('hidden');
        }

        async function showRoomList() {
            document.getElementById('loginView').classList.add('hidden');
            document.getElementById('roomListView').classList.remove('hidden');
            document.getElementById('chatRoomView').classList.add('hidden');
            loadRooms();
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
            const roomName = document.getElementById('roomNameInput').value.trim();
            if (!roomName) return;

            try {
                await window.firebaseApp.addDoc(window.firebaseApp.collection(db, "rooms"), {
                    name: roomName,
                    createdAt: window.firebaseApp.serverTimestamp(),
                    createdBy: currentUser.uid
                });
                closeCreateRoomModal();
                loadRooms();
            } catch (e) {
                console.log("Simulasi tambah room lokal:", e);
                // Fallback lokal
                closeCreateRoomModal();
                const container = document.getElementById('roomsContainer');
                const div = document.createElement('div');
                div.className = "flex justify-between items-center p-3 bg-slate-50 hover:bg-slate-100 rounded-xl transition cursor-pointer";
                div.innerHTML = `
                    <div>
                        <h4 class="text-xs font-bold text-slate-800">${roomName}</h4>
                        <p class="text-[10px] text-slate-400">Dibuat oleh ${currentUser.displayName}</p>
                    </div>
                    <span class="text-xs text-orange-500 font-medium">Gabung &rarr;</span>
                `;
                div.onclick = () => enterRoom('local-room-' + Date.now(), roomName);
                container.prepend(div);
            }
        }

        async function loadRooms() {
            const container = document.getElementById('roomsContainer');
            container.innerHTML = '<p class="text-xs text-slate-400 text-center py-4">Memuat daftar room...</p>';

            try {
                const querySnapshot = await window.firebaseApp.getDocs(window.firebaseApp.collection(db, "rooms"));
                container.innerHTML = '';
                if (querySnapshot.empty) {
                    container.innerHTML = '<p class="text-xs text-slate-400 text-center py-4">Belum ada room. Buat room pertamamu!</p>';
                    return;
                }
                querySnapshot.forEach((docSnap) => {
                    const room = docSnap.data();
                    const roomId = docSnap.id;
                    appendRoomElement(container, roomId, room.name);
                });
            } catch (e) {
                console.log("Gagal memuat dari Firestore, tampilkan data contoh:", e);
                container.innerHTML = '';
                appendRoomElement(container, 'room-1', 'Lobi Utama ngeBacot!');
                appendRoomElement(container, 'room-2', 'Ngobrol Santai & Coding');
            }
        }

        function appendRoomElement(container, roomId, roomName) {
            const div = document.createElement('div');
            div.className = "flex justify-between items-center p-3.5 bg-slate-50 hover:bg-slate-100 rounded-xl transition cursor-pointer border border-slate-100";
            div.innerHTML = `
                <div>
                    <h4 class="text-xs font-bold text-slate-800">${roomName}</h4>
                    <p class="text-[10px] text-slate-400">Ketuk untuk bergabung</p>
                </div>
                <span class="text-xs bg-orange-500 text-white font-medium px-3 py-1.5 rounded-lg shadow-sm">Gabung</span>
            `;
            div.onclick = () => enterRoom(roomId, roomName);
            container.appendChild(div);
        }

        function enterRoom(roomId, roomName) {
            currentRoomId = roomId;
            document.getElementById('roomListView').classList.add('hidden');
            document.getElementById('chatRoomView').classList.remove('hidden');
            document.getElementById('currentRoomTitle').textContent = roomName;
            loadMessages();
        }

        function leaveRoom() {
            if (unsubscribeMessages) {
                unsubscribeMessages();
                unsubscribeMessages = null;
            }
            currentRoomId = null;
            showRoomList();
        }

        function loadMessages() {
            const container = document.getElementById('messagesContainer');
            container.innerHTML = '<p class="text-xs text-slate-400 text-center py-4">Memuat pesan...</p>';

            try {
                const q = window.firebaseApp.query(
                    window.firebaseApp.collection(db, "rooms", currentRoomId, "messages"),
                    window.firebaseApp.where("roomId", "==", currentRoomId)
                );
                // Menggunakan onSnapshot untuk real-time update
                unsubscribeMessages = window.firebaseApp.onSnapshot(window.firebaseApp.collection(db, "rooms", currentRoomId, "messages"), (snapshot) => {
                    container.innerHTML = '';
                    if (snapshot.empty) {
                        container.innerHTML = '<p class="text-xs text-slate-400 text-center py-4">Belum ada pesan di room ini. Yuk mulai ngobrol!</p>';
                        return;
                    }
                    snapshot.forEach((doc) => {
                        const msg = doc.data();
                        appendMessageElement(container, msg);
                    });
                    container.scrollTop = container.scrollHeight;
                });
            } catch (e) {
                console.log("Realtime listener gagal, menggunakan mode dummy pesan:", e);
                container.innerHTML = `
                    <div class="flex items-start space-x-2">
                        <div class="w-7 h-7 bg-orange-200 text-orange-600 rounded-full flex items-center justify-center text-xs font-bold">T</div>
                        <div class="bg-white p-3 rounded-2xl shadow-sm border border-slate-100 max-w-[80%]">
                            <p class="text-[10px] font-bold text-orange-500 mb-0.5">Sistem</p>
                            <p class="text-xs text-slate-800">Selamat datang di room obrolan! Silakan ketik pesan di bawah.</p>
                        </div>
                    </div>
                `;
            }
        }

        function appendMessageElement(container, msg) {
            const isMe = currentUser && msg.uid === currentUser.uid;
            const div = document.createElement('div');
            div.className = `flex items-start space-x-2 ${isMe ? 'flex-row-reverse space-x-reverse' : ''}`;
            div.innerHTML = `
                <img src="${msg.photoURL || 'https://via.placeholder.com/28'}" alt="Avatar" class="w-7 h-7 rounded-full object-cover border border-slate-200">
                <div class="bg-white p-3 rounded-2xl shadow-sm border border-slate-100 max-w-[75%] ${isMe ? 'bg-orange-50 border-orange-100' : ''}">
                    <p class="text-[10px] font-bold ${isMe ? 'text-orange-600' : 'text-slate-600'} mb-0.5">${msg.displayName}</p>
                    <p class="text-xs text-slate-800 break-words">${msg.text}</p>
                </div>
            `;
            container.appendChild(div);
        }

        async function sendMessage(event) {
            event.preventDefault();
            const input = document.getElementById('messageInput');
            const text = input.value.trim();
            if (!text || !currentUser) return;

            const messageData = {
                text: text,
                uid: currentUser.uid,
                displayName: currentUser.displayName || 'Tamu',
                photoURL: currentUser.photoURL || '',
                createdAt: window.firebaseApp.serverTimestamp()
            };

            input.value = '';

            try {
                await window.firebaseApp.addDoc(window.firebaseApp.collection(db, "rooms", currentRoomId, "messages"), messageData);
            } catch (e) {
                console.log("Gagal kirim ke Firestore, tambahkan secara lokal:", e);
                const container = document.getElementById('messagesContainer');
                appendMessageElement(container, messageData);
                container.scrollTop = container.scrollHeight;
            }
        }