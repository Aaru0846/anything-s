const statusText = document.getElementById("status");
const createBtn = document.getElementById("createRoom");
const joinBtn = document.getElementById("joinRoom");
const roomInput = document.getElementById("roomCode");
const video = document.getElementById("localVideo");
const stopBtn = document.getElementById("stopSharing");

let socket;
let peer;
let stream;

function connect() {
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  socket = new WebSocket(protocol + "//" + location.host);

  socket.onopen = () => {
    statusText.textContent = "Connected";
  };

  socket.onmessage = async (event) => {
    const data = JSON.parse(event.data);

    if (data.type === "room-created") {
      statusText.textContent = "Room code: " + data.room;
    }

    if (data.type === "guest-joined") {
      statusText.textContent = "Participant joined";
    }

    if (data.type === "offer") {
      await peer.setRemoteDescription(data.offer);
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      socket.send(JSON.stringify({
        type: "answer",
        answer
      }));
    }

    if (data.type === "answer") {
      await peer.setRemoteDescription(data.answer);
    }

    if (data.type === "candidate" && data.candidate) {
      await peer.addIceCandidate(data.candidate);
    }

    if (data.type === "stop") {
      stopSharing();
      statusText.textContent = "Sharing stopped";
    }
  };
}

function makePeer() {
  peer = new RTCPeerConnection({
    iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
  });

  peer.onicecandidate = (event) => {
    if (event.candidate && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({
        type: "candidate",
        candidate: event.candidate
      }));
    }
  };

  peer.ontrack = (event) => {
    video.srcObject = event.streams[0];
  };
}

createBtn.onclick = () => {
  connect();
  socket.addEventListener("open", () => {
    socket.send(JSON.stringify({ type: "create-room" }));
  }, { once: true });
};

joinBtn.onclick = async () => {
  const room = roomInput.value.trim();
  if (!room) {
    statusText.textContent = "Enter room code";
    return;
  }

  const consent = confirm(
    "Allow camera and microphone sharing? You can stop anytime."
  );
  if (!consent) return;

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true
    });

    video.srcObject = stream;
    makePeer();

    stream.getTracks().forEach(track => peer.addTrack(track, stream));

    connect();
    socket.addEventListener("open", async () => {
      socket.send(JSON.stringify({
        type: "join-room",
        room
      }));

      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);

      socket.send(JSON.stringify({
        type: "offer",
        offer
      }));
    }, { once: true });

    statusText.textContent = "Sharing started";
  } catch (error) {
    statusText.textContent = "Camera permission or connection failed";
  }
};

function stopSharing() {
  if (stream) {
    stream.getTracks().forEach(track => track.stop());
    stream = null;
  }
  if (peer) {
    peer.close();
    peer = null;
  }
  video.srcObject = null;
}

stopBtn.onclick = () => {
  stopSharing();
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "stop" }));
  }
  statusText.textContent = "Sharing stopped";
};
