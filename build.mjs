import {mkdirSync,copyFileSync} from 'node:fs'
mkdirSync('dist',{recursive:true})
for(const file of ['index.html','winner.jpg','OFL.txt'])copyFileSync(file,'dist/'+file)
