// Stands in for the online connection: messages go through the test instead of the internet. Same functions as peerjs.min.js, as far as the game uses them.
(()=>{class Em{constructor(){this.h={}}on(e,f){(this.h[e]=this.h[e]||[]).push(f)}emit(e,...a){(this.h[e]||[]).forEach(f=>{try{f(...a)}catch(x){console.log('ERR '+x.message)}})}}
const peers={};let rid=()=>Math.random().toString(36).slice(2,9);
class Conn extends Em{constructor(p,cid,peerId){super();this.p=p;this.cid=cid;this.peer=peerId;this.open=false;p.conns[cid]=this}
 send(m){if(!this.open)return;window.__bus_send(JSON.stringify({type:'data',to:this.peer,cid:this.cid,m}))}
 close(){if(this.closed)return;this.closed=true;this.open=false;window.__bus_send(JSON.stringify({type:'close',to:this.peer,cid:this.cid}));setTimeout(()=>this.emit('close'),0)}}
class Peer extends Em{constructor(id){super();this.id=id||'anon-'+rid();this.conns={};this.destroyed=false;this.disconnected=false;peers[this.id]=this;window.__bus_send(JSON.stringify({type:'reg',id:this.id}));setTimeout(()=>this.emit('open',this.id),50)}
 connect(id){const c=new Conn(this,rid(),id);window.__bus_send(JSON.stringify({type:'connect',to:id,from:this.id,cid:c.cid}));return c}
 destroy(){this.destroyed=true;Object.values(this.conns).forEach(c=>c.close());delete peers[this.id]}
 reconnect(){}}
window.__bus_recv=s=>{const m=JSON.parse(s),p=peers[m.to];if(!p||p.destroyed)return;
 if(m.type==='connect'){const c=new Conn(p,m.cid,m.from);c.open=true;p.emit('connection',c);window.__bus_send(JSON.stringify({type:'accept',to:m.from,cid:m.cid}));setTimeout(()=>c.emit('open'),10)}
 else if(m.type==='accept'){const c=p.conns[m.cid];if(c){c.open=true;c.emit('open')}}
 else if(m.type==='data'){const c=p.conns[m.cid];if(c&&!c.closed)c.emit('data',m.m)}
 else if(m.type==='close'){const c=p.conns[m.cid];if(c&&!c.closed){c.closed=true;c.open=false;c.emit('close')}}};
window.Peer=Peer;window.__peers=peers;})();
