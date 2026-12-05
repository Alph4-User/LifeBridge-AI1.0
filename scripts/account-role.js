// Operator-only command: register the account normally, then run this locally.
if(typeof process.loadEnvFile==='function'){try{process.loadEnvFile()}catch(e){if(e.code!=='ENOENT')throw e}}
const {setAccountRole}=require('../lib/accounts')
const [email,role]=process.argv.slice(2)
if(!email||!['admin','user'].includes(role)){console.error('Usage: node scripts/account-role.js <registered-email> <admin|user>');process.exitCode=1}
else{try{setAccountRole(email,role);console.log('Account role updated:',role)}catch(e){console.error(e.message);process.exitCode=1}}
