'use strict';
importScripts('vendor/chess.min.js','study-pgn-pack.js?v=1');
self.onmessage=async ({data})=>{
 try{const packed=CAStudyPack.prepare(await data.file.text());self.postMessage({packed});}
 catch(error){self.postMessage({error:error.message||'Could not parse PGN.'});}
};
