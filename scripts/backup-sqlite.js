'use strict';
const {DatabaseSync}=require('node:sqlite');
const {chmodSync,mkdirSync,realpathSync,statSync}=require('node:fs');
const {isAbsolute,join,relative,sep}=require('node:path');

function backup(dataDir,backupRoot){
 if(!dataDir||!backupRoot||!isAbsolute(dataDir)||!isAbsolute(backupRoot))
  throw new Error('Provide absolute paths for the data directory and an existing private backup directory.');
 const sourceDir=realpathSync(dataDir),root=realpathSync(backupRoot);
 const rel=relative(sourceDir,root);
 if(!rel||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep)))
  throw new Error('Keep the backup directory outside the application data directory.');
 if(!statSync(root).isDirectory()||(process.platform!=='win32'&&(statSync(root).mode&0o077)!==0))
  throw new Error('The backup directory must be private and accessible only to its owner.');
 const source=join(sourceDir,'accounts.sqlite');
 if(!statSync(source).isFile())throw new Error('Expected an existing accounts.sqlite file.');
 const destination=join(root,'lifebridge-'+new Date().toISOString().replace(/[:.]/g,'-'));
 mkdirSync(destination,{mode:0o700});
 const output=join(destination,'accounts.sqlite');
 const db=new DatabaseSync(source,{readOnly:true});
 try{
  db.exec('PRAGMA busy_timeout=5000');
  db.prepare('VACUUM INTO ?').run(output);
 }finally{db.close()}
 chmodSync(output,0o600);
 const copy=new DatabaseSync(output,{readOnly:true});
 try{
  const results=copy.prepare('PRAGMA integrity_check').all();
  if(results.length!==1||results[0].integrity_check!=='ok')
   throw new Error('Backup integrity check failed. Do not restore this copy.');
 }finally{copy.close()}
 return output;
}

if(require.main===module){
 try{console.log('Verified SQLite snapshot: '+backup(...process.argv.slice(2)))}
 catch(error){console.error(error.message);process.exitCode=1}
}
module.exports={backup};
