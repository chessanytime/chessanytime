/* Number-based study grouping: ranges only, never renumber positions. */
(function(root){
 'use strict';
 const MAX_PARTS=200;
 function splitByCount(total,size){
  if(!Number.isInteger(total)||total<1||total>20000)throw Error('Invalid study puzzle count.');
  if(!Number.isInteger(size)||size<1||size>20000)throw Error('Enter a whole number of puzzles per part (1–20,000).');
  if(Math.ceil(total/size)>MAX_PARTS)throw Error('Choose at least '+Math.ceil(total/MAX_PARTS)+' puzzles per part (maximum '+MAX_PARTS+' parts).');
  const parts=[];for(let start=1;start<=total;start+=size)parts.push({title:'Part '+(parts.length+1),start,end:Math.min(total,start+size-1)});
  return parts.length>1?parts:[];
 }
 function chooseParts(mode,total,source,size){
  if(mode==='original')return Array.isArray(source)?source:[];
  if(mode==='single')return [];
  if(mode==='count')return splitByCount(total,size);
  throw Error('Invalid grouping option.');
 }
 const api={splitByCount,chooseParts,MAX_PARTS};if(typeof module==='object'&&module.exports)module.exports=api;else root.CAStudyPartition=api;
})(typeof globalThis!=='undefined'?globalThis:this);
