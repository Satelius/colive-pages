export async function read(path){
 if(path==='/index')return fetch('records/index.json')
 if(path==='/geometry'||path==='/humanoid')return fetch('records'+path+'.bin')
 const [,kind,key,field]=path.split('/')
 const file=kind==='trace'?'trace.bin':field==='channels.json'?'channels.json.bin':'sleeve.bin'
 const response=await fetch('records/'+key+'/'+file)
 if(!response.ok)throw new Error('回放文件加载失败 '+response.status)
 const data=new Response(response.body.pipeThrough(new DecompressionStream('gzip')))
 if(file!=='sleeve.bin'||!key.startsWith('g1_'))return data
 const planes=new Uint8Array(await data.arrayBuffer())
 const coords=new Uint8Array(planes.length)
 const n=planes.length/6
 for(let axis=0;axis<3;axis++){
   for(let i=0;i<n;i++){
     coords[6*i+axis*2]=planes[axis*n+i]
     coords[6*i+axis*2+1]=planes[(axis+3)*n+i]
   }
 }
 return new Response(coords)
}

export function imagePath(key,filename){
 return 'records/'+key+'/'+filename.replace('.png','.webp')
}
