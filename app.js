// Pembungkus aman untuk localStorage agar tidak macet di iframe/browser ketat
        const memoryStorage = {};
        function getStorage(key, fallback) {
            try {
                const raw = localStorage.getItem(key);
                return raw ? JSON.parse(raw) : fallback;
            } catch (e) {
                return memoryStorage[key] !== undefined ? memoryStorage[key] : fallback;
            }
        }
        function setStorage(key, value) {
            memoryStorage[key] = value;
            try {
                localStorage.setItem(key, JSON.stringify(value));
            } catch (e) {
                // Abaikan jika localStorage diblokir, gunakan memoryStorage
            }
        }
        function removeStorage(key) {
            delete memoryStorage[key];
            try {
                localStorage.removeItem(key);
            } catch (e) {
                // Abaikan jika localStorage diblokir
            }
        }

        // Simulasi State Sederhana (Ganti dengan Firebase/Backend sesuai kebutuhan)
        let currentUser = getStorage('chat_user', null);
        let activeRoom = null;

        // Cek Status Login Saat Muat
        window.onload = function() {
            if (currentUser) {
                showApp();
            }
        };

        function loginGoogle() {
            // Simulasi Login Google sukses
            currentUser = {
                uid: 'user_' + Math.random().toString(36).substring(2, 9),
                name: 'Pengguna Baru',
                avatar: 'https://via.placeholder.com/150'
            };
            setStorage('chat_user', currentUser);
            showApp();
        }

        function logout() {
            removeStorage('chat_user');
            currentUser = null;
            document.getElementById('app-screen').classList.add('hidden');
            document.getElementById('login-screen').classList.remove('hidden');
        }

        function showApp() {
            document.getElementById('login-screen').classList.add('hidden');
            document.getElementById('app-screen').classList.remove('hidden');
            document.getElementById('user-name').innerText = currentUser.name;
            document.getElementById('user-avatar').src = currentUser.avatar;
            renderRooms();
        }

        function openCreateRoomModal() {
            let roomName = prompt("Masukkan nama room:");
            if (roomName && roomName.trim()) {
                let rooms = getStorage('chat_rooms', []);
                rooms.push({
                    id: 'room_' + Date.now(),
                    name: roomName.trim(),
                    creatorUid: currentUser.uid,
                    admins: [currentUser.uid],
                    members: [currentUser.uid],
                    messages: []
                });
                setStorage('chat_rooms', rooms);
                renderRooms();
            }
        }

        function renderRooms() {
            let rooms = getStorage('chat_rooms', []);
            let container = document.getElementById('room-list');
            container.innerHTML = '';
            
            if (rooms.length === 0) {
                container.innerHTML = `<p class="text-gray-400 text-sm col-span-2 text-center py-4">Belum ada room. Buat room baru yuk!</p>`;
                return;
            }

            rooms.forEach(room => {
                container.innerHTML += `
                    <div class="border rounded-xl p-4 flex justify-between items-center bg-gray-50">
                        <div>
                            <h4 class="font-semibold text-gray-800">${room.name}</h4>
                            <p class="text-xs text-gray-500">${room.members.length} Anggota</p>
                        </div>
                        <button onclick="joinRoom('${room.id}')" class="bg-gray-800 text-white text-xs px-3 py-1.5 rounded-lg hover:bg-gray-900">Masuk</button>
                    </div>
                `;
            });
        }

        function joinRoom(roomId) {
            let rooms = getStorage('chat_rooms', []);
            let room = rooms.find(r => r.id === roomId);
            
            if (room) {
                // Cek apakah di-kick sebelumnya (opsional, untuk saat ini langsung masukkan jika belum ada)
                if (!room.members.includes(currentUser.uid)) {
                    room.members.push(currentUser.uid);
                    setStorage('chat_rooms', rooms);
                }
                activeRoom = room;
                document.getElementById('current-room-title').innerText = room.name;
                document.getElementById('room-modal').classList.remove('hidden');
                renderRoomDetails();
            }
        }

        function leaveRoom() {
            activeRoom = null;
            document.getElementById('room-modal').classList.add('hidden');
            renderRooms();
        }

        function renderRoomDetails() {
            if (!activeRoom) return;
            // Render anggota & cek hak akses kick
            let memberContainer = document.getElementById('room-members');
            memberContainer.innerHTML = '';

            let isOwnerOrAdmin = activeRoom.creatorUid === currentUser.uid || activeRoom.admins.includes(currentUser.uid);

            activeRoom.members.forEach(memberId => {
                let isSelf = memberId === currentUser.uid;
                let kickBtn = (isOwnerOrAdmin && !isSelf && memberId !== activeRoom.creatorUid) 
                    ? `<button onclick="kickUser('${memberId}')" class="text-red-500 hover:text-red-700 text-xs font-medium ml-2">Kick</button>` 
                    : '';

                memberContainer.innerHTML += `
                    <div class="flex justify-between items-center text-xs bg-gray-50 p-2 rounded-lg">
                        <span class="truncate">${memberId === activeRoom.creatorUid ? '👑 ' : ''}${memberId}</span>
                        ${kickBtn}
                    </div>
                `;
            });

            renderMessages();
        }

        function renderMessages() {
            if (!activeRoom) return;
            let chatContainer = document.getElementById('chat-messages');
            chatContainer.innerHTML = '';

            if (!activeRoom.messages || activeRoom.messages.length === 0) {
                chatContainer.innerHTML = `<p class="text-gray-400 text-xs text-center py-4">Belum ada pesan. Mulai obrolan sekarang!</p>`;
                return;
            }

            activeRoom.messages.forEach(msg => {
                let isSelf = msg.sender === currentUser.uid;
                chatContainer.innerHTML += `
                    <div class="flex flex-col ${isSelf ? 'items-end' : 'items-start'}">
                        <span class="text-[10px] text-gray-400 mb-0.5">${isSelf ? 'Kamu' : msg.sender}</span>
                        <div class="${isSelf ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-800'} px-3 py-2 rounded-xl max-w-[80%] break-words">
                            ${msg.text}
                        </div>
                    </div>
                `;
            });
            chatContainer.scrollTop = chatContainer.scrollHeight;
        }

        function kickUser(memberId) {
            if (!activeRoom) return;
            let rooms = getStorage('chat_rooms', []);
            let roomIndex = rooms.findIndex(r => r.id === activeRoom.id);

            if (roomIndex !== -1) {
                rooms[roomIndex].members = rooms[roomIndex].members.filter(id => id !== memberId);
                setStorage('chat_rooms', rooms);
                activeRoom = rooms[roomIndex];
                renderRoomDetails();
            }
        }

        function sendMessage(e) {
            e.preventDefault();
            let input = document.getElementById('chat-input');
            let text = input.value.trim();
            if(!text || !activeRoom) return;

            let rooms = getStorage('chat_rooms', []);
            let roomIndex = rooms.findIndex(r => r.id === activeRoom.id);

            if(roomIndex !== -1) {
                rooms[roomIndex].messages.push({ sender: currentUser.uid, text: text });
                setStorage('chat_rooms', rooms);
                activeRoom = rooms[roomIndex];
                input.value = '';
                renderMessages();
            }
        }