// Prepare legal sequential PGN puzzles, including recursive PGN variations, for private R2.
const fs=require('node:fs'),path=require('node:path');
const {parsePGN,validateParts,detectParts}=require('../js/study-pgn-pack.js');
const {splitByCount}=require('../js/study-partition.js');
if(require.main===module){
 const [pgn,cover,slug,title,visibility='draft',...assigned]=process.argv.slice(2);
 let partsFile=null;const flag=assigned.indexOf('--parts');
 if(flag!==-1){partsFile=assigned[flag+1];if(!partsFile)throw Error('--parts requires a JSON file');assigned.splice(flag,2);}
 let partSize=null;const countFlag=assigned.indexOf('--part-size');if(countFlag!==-1){partSize=Number(assigned[countFlag+1]);if(!Number.isInteger(partSize)||partSize<1||partSize>20000)throw Error('--part-size requires a positive integer up to 20,000');assigned.splice(countFlag,2);if(partsFile)throw Error('Choose either --parts or --part-size, not both.');}
 let ratingLevel='';const ratingFlag=assigned.indexOf('--rating-level');
 if(ratingFlag!==-1){ratingLevel=(assigned[ratingFlag+1]||'').trim();if(!ratingLevel||ratingLevel.length>80||ratingLevel.startsWith('--'))throw Error('--rating-level requires a level of 1–80 characters');assigned.splice(ratingFlag,2);}
 if(!pgn||!cover||!slug||!title||!(/^[a-z0-9][a-z0-9_-]{0,79}$/.test(slug))||!['draft','public','restricted'].includes(visibility)){console.error('Usage: node tools/prepare_study.cjs input.pgn cover.webp study-slug "Title" draft|public|restricted [username ...] [--parts parts.json | --part-size 100] [--rating-level "1200–1600"]');process.exit(1);}
 const topics=[],puzzles=parsePGN(fs.readFileSync(pgn,'utf8'),topics),ext=path.extname(cover).toLowerCase();
 const originalParts=detectParts(topics),parts=partsFile?validateParts(JSON.parse(fs.readFileSync(partsFile,'utf8')),puzzles.length):partSize!==null?splitByCount(puzzles.length,partSize):originalParts;
 if(!['.webp','.png','.jpg','.jpeg'].includes(ext))throw Error('Cover must be PNG, JPEG or WebP');
 const out=path.resolve('study-upload'),dir=path.join(out,slug);
 fs.mkdirSync(dir,{recursive:true});
 const catalogPath=path.join(out,'catalog.json'),catalog=fs.existsSync(catalogPath)?JSON.parse(fs.readFileSync(catalogPath,'utf8')):{studies:[]};
 if(catalog.studies.some(s=>s.id===slug))throw Error('Study slug already exists; use a new version slug to avoid corrupting progress.');
 fs.copyFileSync(pgn,path.join(dir,'puzzles.pgn'));fs.copyFileSync(cover,path.join(dir,'cover'+ext));
 const lines=[],index=[];let offset=0;
 for(const p of puzzles){const line=JSON.stringify(p),len=Buffer.byteLength(line);index.push([offset,len]);lines.push(line);offset+=len+1;}
 fs.writeFileSync(path.join(dir,'puzzles.ndjson'),lines.join('\n')+'\n');fs.writeFileSync(path.join(dir,'index.json'),JSON.stringify(index));
 catalog.studies.push({id:slug,title,description:'',total:puzzles.length,format:'indexed-v1',cover:'cover'+ext,visibility,assigned:assigned.map(x=>x.toLowerCase()),...(parts.length?{parts}:{}),...(partSize!==null?{originalParts,partGrouping:{mode:'count',size:partSize}}:{}),...(ratingLevel?{ratingLevel}:{})});
 fs.writeFileSync(catalogPath,JSON.stringify(catalog,null,2)+'\n');
 console.log('Prepared '+puzzles.length+' puzzles ('+puzzles.filter(p=>p.unavailable).length+' ungraded). Upload '+dir+' to private R2, then catalog.json last.');
}
module.exports={parsePGN,validateParts,detectParts};
