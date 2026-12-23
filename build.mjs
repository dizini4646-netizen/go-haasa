import {mkdirSync,copyFileSync} from 'node:fs'
mkdirSync('dist',{recursive:true})
for(const file of ['index.html','winner.jpg','share-10.png','title.png','subtitle.png','OFL.txt','dashboard.html','dashboard.js','game.mjs'])copyFileSync(file,'dist/'+file)
