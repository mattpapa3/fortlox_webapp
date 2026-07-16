const fs = require('fs');

const backupPath = 'C:\\Users\\mattp\\AppData\\Roaming\\Code\\User\\History\\51cd6336\\QTRT.css';
const targetPath = 'c:\\Users\\mattp\\OneDrive\\Desktop\\Projects\\fortlox_webapp\\app\\globals.css';

fs.copyFileSync(backupPath, targetPath);
console.log('globals.css restored successfully!');
