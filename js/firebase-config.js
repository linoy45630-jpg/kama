/*
 * הגדרות חיבור ל-Firebase.
 * כל עוד apiKey נשאר "YOUR_API_KEY" האתר עובד במצב מקומי:
 * הנתונים נשמרים רק בדפדפן הנוכחי, בלי התחברות.
 *
 * ההוראות המלאות נמצאות בקובץ README.md.
 * הערכים כאן אינם סודיים (Firebase מיועד לחשוף אותם באתר);
 * מה שמגן על הנתונים הם חוקי האבטחה בקובץ firestore.rules.
 */
window.KAMA_CONFIG = {
  firebase: {
    apiKey: "AIzaSyC6ynENW61ltrbr7f_gE7DwhR9aeIeebZo",
    authDomain: "kama-ec2b6.firebaseapp.com",
    projectId: "kama-ec2b6",
    storageBucket: "kama-ec2b6.firebasestorage.app",
    messagingSenderId: "449854633956",
    appId: "1:449854633956:web:abcb2af04a284cdac739f1"
  },

  // שיטות הכניסה שיוצגו במסך ההתחברות: "google" ו/או "phone" (קוד SMS, דורש תוכנית Blaze)
  authMethods: ["google"],

  // מנהלת המערכת: רואה את מסך ניהול ההרשאות.
  // חשוב: אותו מייל צריך להופיע גם בקובץ firestore.rules – שם נאכפת ההרשאה בפועל.
  owners: {
    emails: ["linoy45630@gmail.com"]
  }
};
