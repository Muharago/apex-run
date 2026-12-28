// ===== Firebase 연결 설정 =====
// Firebase 콘솔 > 프로젝트 설정 > 내 앱(웹)에 나오는 firebaseConfig 값을 아래 따옴표 안에 옮겨 적으세요.
// 이 값들은 웹페이지에 공개되어도 되는 식별 정보입니다. 실제 보호는 firestore.rules가 합니다.
// (서비스 계정 키 .json 파일은 비밀이므로 절대 이 폴더에 넣지 마세요.)
window.G = window.G || {};
G.FIREBASE = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  appId: '',
};
