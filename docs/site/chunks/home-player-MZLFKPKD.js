import{a as ii}from"./chunk-VC46IEJQ.js";var Sn=typeof __PKG_VERSION__<"u"?__PKG_VERSION__:"0.0.0-dev";var ct=null;var ir=new WeakMap;function rn(i,e){let t=ir.get(i);t||(t=new Set,ir.set(i,t)),t.add(e)}var yt=class{constructor(e){this.subscribers=new Set;this.value=e}get(){if(ct){let e=ct;this.subscribers.add(e),rn(e,()=>this.subscribers.delete(e))}return this.value}set(e){Object.is(this.value,e)||(this.value=e,this.notify())}update(e){this.set(e(this.value))}subscribe(e){return this.subscribers.add(e),()=>this.subscribers.delete(e)}notify(){Array.from(this.subscribers).forEach(e=>{try{e()}catch(t){console.error("[Scarlett Player] Error in signal subscriber:",t)}})}destroy(){this.subscribers.clear()}getSubscriberCount(){return this.subscribers.size}};function sn(i){return new yt(i)}var ut={playbackState:"idle",playing:!1,paused:!0,ended:!1,buffering:!1,waiting:!1,seeking:!1,currentTime:0,duration:NaN,buffered:null,bufferedAmount:0,mediaType:"unknown",source:null,title:"",poster:"",volume:1,muted:!1,playbackRate:1,fullscreen:!1,pip:!1,controlsVisible:!0,qualities:[],currentQuality:null,audioTracks:[],currentAudioTrack:null,textTracks:[],currentTextTrack:null,live:!1,liveEdge:!0,seekableRange:null,liveLatency:0,lowLatencyMode:!1,chapters:[],currentChapter:null,error:null,bandwidth:0,autoplay:!1,loop:!1,airplayAvailable:!1,airplayActive:!1,chromecastAvailable:!1,chromecastActive:!1,thumbnails:null,interacting:!1,hovering:!1,focused:!1},bt=class{constructor(e){this.signals=new Map;this.changeSubscribers=new Set;this.definedDefaults=new Map;this.lastValues=new Map;this.destroyed=!1;this.initializeSignals(e)}initializeSignals(e){let t={...ut,...e};for(let[n,r]of Object.entries(t))this.createSignal(n,r)}createSignal(e,t){let n=sn(t);this.lastValues.set(e,t),n.subscribe(()=>{this.notifyChangeSubscribers(e)}),this.signals.set(e,n)}define(e,t){if(this.signals.has(e)){let n=this.definedDefaults.has(e),r=e in ut,s=n?this.definedDefaults.get(e):ut[e];(n||r)&&!Object.is(s,t)&&console.warn(`[StateManager] State key "${String(e)}" is already defined with a different default. Keeping:`,s,"ignoring:",t);return}this.definedDefaults.set(e,t),this.createSignal(e,t)}get(e){if(this.destroyed)throw new Error(`[StateManager] Manager is destroyed (reading '${e}')`);let t=this.signals.get(e);if(!t)throw new Error(`[StateManager] Unknown state key: ${e}`);return t}getValue(e){return this.get(e).get()}set(e,t){this.get(e).set(t)}update(e){for(let[t,n]of Object.entries(e)){let r=t;this.signals.has(r)&&this.set(r,n)}}subscribeToKey(e,t){let n=this.get(e);return n.subscribe(()=>{t(n.get())})}subscribe(e){return this.changeSubscribers.add(e),()=>this.changeSubscribers.delete(e)}notifyChangeSubscribers(e){let n=this.get(e).get(),r=this.lastValues.get(e);this.lastValues.set(e,n);let s={key:e,value:n,previousValue:r};Array.from(this.changeSubscribers).forEach(a=>{try{a(s)}catch(c){console.error("[StateManager] Error in change subscriber:",c)}})}reset(){this.update({...ut,...Object.fromEntries(this.definedDefaults)})}resetKey(e){let t=e in ut?ut[e]:this.definedDefaults.get(e);this.set(e,t)}snapshot(){let e={};for(let[t,n]of this.signals)e[t]=n.get();return Object.freeze(e)}getSubscriberCount(e){return this.signals.get(e)?.getSubscriberCount()??0}destroy(){this.signals.forEach(e=>e.destroy()),this.signals.clear(),this.changeSubscribers.clear(),this.lastValues.clear(),this.destroyed=!0}};var ui={maxListeners:100,async:!1,interceptors:!0},Et=class{constructor(e){this.listeners=new Map;this.onceListeners=new Map;this.interceptors=new Map;this.options={...ui,...e}}on(e,t){return this.listeners.has(e)||this.listeners.set(e,new Set),this.listeners.get(e).add(t),this.checkMaxListeners(e),()=>this.off(e,t)}once(e,t){this.onceListeners.has(e)||this.onceListeners.set(e,new Set);let n=this.onceListeners.get(e);return n.add(t),this.listeners.has(e)||this.listeners.set(e,new Set),()=>{n.delete(t)}}off(e,t){let n=this.listeners.get(e);n&&(n.delete(t),n.size===0&&this.listeners.delete(e));let r=this.onceListeners.get(e);r&&(r.delete(t),r.size===0&&this.onceListeners.delete(e))}emit(e,t){let n=this.runInterceptors(e,t);if(n===null)return;let r=this.listeners.get(e);r&&Array.from(r).forEach(c=>{this.safeCallHandler(c,n)});let s=this.onceListeners.get(e);s&&(Array.from(s).forEach(c=>{s.delete(c),this.safeCallHandler(c,n)}),s.size===0&&this.onceListeners.delete(e))}async emitAsync(e,t){let n=await this.runInterceptorsAsync(e,t);if(n===null)return;let r=this.listeners.get(e);if(r){let a=Array.from(r).map(c=>this.safeCallHandlerAsync(c,n));await Promise.all(a)}let s=this.onceListeners.get(e);if(s){let c=Array.from(s).map(l=>(s.delete(l),this.safeCallHandlerAsync(l,n)));await Promise.all(c),s.size===0&&this.onceListeners.delete(e)}}intercept(e,t){if(!this.options.interceptors)return()=>{};this.interceptors.has(e)||this.interceptors.set(e,new Set);let n=this.interceptors.get(e);return n.add(t),()=>{n.delete(t),n.size===0&&this.interceptors.delete(e)}}removeAllListeners(e){e?(this.listeners.delete(e),this.onceListeners.delete(e)):(this.listeners.clear(),this.onceListeners.clear())}listenerCount(e){let t=this.listeners.get(e)?.size??0,n=this.onceListeners.get(e)?.size??0;return t+n}destroy(){this.listeners.clear(),this.onceListeners.clear(),this.interceptors.clear()}runInterceptors(e,t){if(!this.options.interceptors)return t;let n=this.interceptors.get(e);if(!n||n.size===0)return t;let r=t;for(let s of n)try{if(r=s(r),r===null)return null}catch(a){console.error("[EventBus] Error in interceptor:",a)}return r}async runInterceptorsAsync(e,t){if(!this.options.interceptors)return t;let n=this.interceptors.get(e);if(!n||n.size===0)return t;let r=t;for(let s of n)try{let a=s(r);if(r=a instanceof Promise?await a:a,r===null)return null}catch(a){console.error("[EventBus] Error in interceptor:",a)}return r}safeCallHandler(e,t){try{e(t)}catch(n){console.error("[EventBus] Error in event handler:",n)}}async safeCallHandlerAsync(e,t){try{let n=e(t);n instanceof Promise&&await n}catch(n){console.error("[EventBus] Error in event handler:",n)}}checkMaxListeners(e){let t=this.listenerCount(e);t>this.options.maxListeners&&console.warn(`[EventBus] Max listeners (${this.options.maxListeners}) exceeded for event: ${e}. Current count: ${t}. This may indicate a memory leak.`)}};var or=["debug","info","warn","error"],di=i=>{let t=`${i.scope?`[${i.scope}]`:"[ScarlettPlayer]"} ${i.message}`,n=i.metadata??"";switch(i.level){case"debug":console.debug(t,n);break;case"info":console.info(t,n);break;case"warn":console.warn(t,n);break;case"error":console.error(t,n);break}},wt=class i{constructor(e){this.level=e?.level??"warn",this.scope=e?.scope,this.enabled=e?.enabled??!0,this.handlers=e?.handlers??[di]}child(e){return new i({level:this.level,scope:this.scope?`${this.scope}:${e}`:e,enabled:this.enabled,handlers:this.handlers})}debug(e,t){this.log("debug",e,t)}info(e,t){this.log("info",e,t)}warn(e,t){this.log("warn",e,t)}error(e,t){this.log("error",e,t)}setLevel(e){this.level=e}setEnabled(e){this.enabled=e}addHandler(e){this.handlers.push(e)}removeHandler(e){let t=this.handlers.indexOf(e);t!==-1&&this.handlers.splice(t,1)}log(e,t,n){if(!this.enabled||!this.shouldLog(e))return;let r={level:e,message:t,timestamp:Date.now(),scope:this.scope,metadata:n};for(let s of this.handlers)try{s(r)}catch(a){console.error("[Logger] Handler error:",a)}}shouldLog(e){return or.indexOf(e)>=or.indexOf(this.level)}};var Ge=(L=>(L.SOURCE_NOT_SUPPORTED="SOURCE_NOT_SUPPORTED",L.SOURCE_LOAD_FAILED="SOURCE_LOAD_FAILED",L.PROVIDER_NOT_FOUND="PROVIDER_NOT_FOUND",L.PROVIDER_SETUP_FAILED="PROVIDER_SETUP_FAILED",L.PLUGIN_SETUP_FAILED="PLUGIN_SETUP_FAILED",L.PLUGIN_NOT_FOUND="PLUGIN_NOT_FOUND",L.PLAYBACK_FAILED="PLAYBACK_FAILED",L.MEDIA_DECODE_ERROR="MEDIA_DECODE_ERROR",L.MEDIA_NETWORK_ERROR="MEDIA_NETWORK_ERROR",L.MEDIA_APPEND_ERROR="MEDIA_APPEND_ERROR",L.MEDIA_BUFFER_FULL="MEDIA_BUFFER_FULL",L.PLAYLIST_INVALID="PLAYLIST_INVALID",L.UNKNOWN_ERROR="UNKNOWN_ERROR",L))(Ge||{}),St=class{constructor(e,t,n){this.errors=[];this.eventBus=e,this.logger=t,this.maxHistory=n?.maxHistory??10}handle(e,t){let n=this.normalizeError(e,t);return this.addToHistory(n),this.logError(n),this.eventBus.emit("error",n),n}record(e,t){let n=this.normalizeError(e,t);return this.addToHistory(n),this.logError(n),n}throw(e,t,n){let r={code:e,message:t,fatal:n?.fatal??this.isFatalCode(e),timestamp:Date.now(),context:n?.context,originalError:n?.originalError};return this.handle(r,n?.context)}getHistory(){return[...this.errors]}getLastError(){return this.errors[this.errors.length-1]??null}clearHistory(){this.errors=[]}hasFatalError(){return this.errors.some(e=>e.fatal)}normalizeError(e,t){return this.isPlayerError(e)?{...e,context:{...e.context,...t}}:{code:this.getErrorCode(e),message:e.message,fatal:this.isFatal(e,t),timestamp:Date.now(),context:t,originalError:e}}getErrorCode(e){let t=e.message.toLowerCase();return t.includes("quota")?"MEDIA_BUFFER_FULL":t.includes("append")||t.includes("sourcebuffer")||t.includes("arraybuffer")?"MEDIA_APPEND_ERROR":t.includes("network")?"MEDIA_NETWORK_ERROR":t.includes("decode")?"MEDIA_DECODE_ERROR":t.includes("source")?"SOURCE_LOAD_FAILED":t.includes("plugin")?"PLUGIN_SETUP_FAILED":t.includes("provider")?"PROVIDER_SETUP_FAILED":"UNKNOWN_ERROR"}isFatal(e,t){return t?.operation==="load"?!0:this.isFatalCode(this.getErrorCode(e))}isFatalCode(e){return["SOURCE_NOT_SUPPORTED","PROVIDER_NOT_FOUND","MEDIA_DECODE_ERROR"].includes(e)}isPlayerError(e){return typeof e=="object"&&e!==null&&"code"in e&&"message"in e&&"fatal"in e&&"timestamp"in e}addToHistory(e){this.errors.push(e),this.errors.length>this.maxHistory&&this.errors.shift()}logError(e){let t=`[${e.code}] ${e.message}`;e.fatal?this.logger.error(t,{code:e.code,context:e.context}):this.logger.warn(t,{code:e.code,context:e.context})}};var kt=class{constructor(e,t){this.detachedContainer=null;this.revoked=!1;this.cleanupFns=[];this.pluginId=e,this.stateManager=t.stateManager,this.eventBus=t.eventBus,this.playerContainer=t.container,this.getPluginFn=t.getPlugin,this.getProviderDiagnosticsFn=t.getProviderDiagnostics,this.logger={debug:(n,r)=>t.logger.debug(`[${e}] ${n}`,r),info:(n,r)=>t.logger.info(`[${e}] ${n}`,r),warn:(n,r)=>t.logger.warn(`[${e}] ${n}`,r),error:(n,r)=>t.logger.error(`[${e}] ${n}`,r)}}get container(){return this.revoked?(this.detachedContainer??(this.detachedContainer=document.createElement("div")),this.detachedContainer):this.playerContainer}getState(e){return this.stateManager.getValue(e)}setState(e,t){this.revoked||this.stateManager.set(e,t)}defineState(e,t){this.revoked||this.stateManager.define(e,t)}on(e,t){return this.revoked?()=>{}:this.eventBus.on(e,t)}off(e,t){this.eventBus.off(e,t)}emit(e,t){this.revoked||this.eventBus.emit(e,t)}getPlugin(e){return this.getPluginFn(e)}onDestroy(e){this.cleanupFns.push(e)}subscribeToState(e){return this.revoked?()=>{}:this.stateManager.subscribe(e)}getProviderDiagnostics(){return this.getProviderDiagnosticsFn?this.getProviderDiagnosticsFn():{}}runCleanups(){for(let e of this.cleanupFns)try{e()}catch(t){this.logger.error("Cleanup function failed",{error:t})}this.cleanupFns=[]}revoke(){return this.revoked?!1:(this.revoked=!0,this.runCleanups(),!0)}restore(){this.revoked=!1}getCleanupFns(){return this.cleanupFns}};var Ke={MAX_ERRORS:20,MAX_TIME_RANGES:32,MAX_OBJECT_KEYS:64,MAX_ARRAY_ITEMS:50,MAX_NESTING_DEPTH:4,MAX_NODES:500},lr=new Set(["__proto__","constructor","prototype"]),pi=/(token|secret|password|credential|auth|authorization|cookie|session|signature)/i,hi=/^[A-Za-z][A-Za-z0-9_]{0,39}$/,gi=new Set(["id","userid","viewerid","uid","email","ip","url","uri","src","href","key"]),cr=new Set(["hls.js","native","new","connecting","connected","disconnected","failed","closed","checking","completed","stable","have-local-offer","have-remote-offer","have-local-pranswer","have-remote-pranswer"]),kn=!1,fi=new Set(["playback","network","media","source","player","access","unknown"]),mi=["httpStatus","mediaErrorCode","networkState","readyState","attempts"],vi=["retriesExhausted","reconnectExhausted","reconnecting","timedOut","stalled"];function ur(i){if(typeof i!="string"||i.trim()==="")return null;try{let e=typeof document<"u"?document.baseURI:void 0,t=new URL(i,e);return t.protocol==="blob:"||t.protocol==="data:"?null:t.hostname||null}catch{return null}}function an(i,e=1,t=new WeakSet,n={omitted:0}){if(i===void 0)return;if(e>Ke.MAX_NESTING_DEPTH){n.omitted++;return}if(n.nodes=(n.nodes??0)+1,n.nodes>Ke.MAX_NODES){n.omitted++;return}if(i===null)return null;if(typeof i=="boolean")return i;if(typeof i=="number")return Number.isFinite(i)?i:null;if(typeof i=="string"){if(cr.has(i))return i;n.omitted++;return}if(typeof i!="object"||typeof i.then=="function"||i instanceof Promise){n.omitted++;return}if(t.has(i)){n.omitted++;return}if(t.add(i),Array.isArray(i)){let a=[],c=Math.min(i.length,Ke.MAX_ARRAY_ITEMS);n.omitted+=i.length-c;for(let l=0;l<c;l++){if(n.nodes>=Ke.MAX_NODES){n.omitted+=c-l;break}try{let d=an(i[l],e+1,t,n);d!==void 0&&a.push(d)}catch{n.omitted++}}return a}if(!yi(i)){n.omitted++;return}let r=Object.create(null),s=Object.keys(i);for(let a=0;a<s.length;a++){if(a>=Ke.MAX_OBJECT_KEYS||n.nodes>=Ke.MAX_NODES){n.omitted+=s.length-a;break}let c=s[a];if(!bi(c)){n.omitted++;continue}try{let l=i[c],d=an(l,e+1,t,n);d!==void 0&&(r[c]=d)}catch{n.omitted++}}return r}function yi(i){try{let e=Object.getPrototypeOf(i);return e===null||e===Object.prototype}catch{return!1}}function bi(i){return hi.test(i)&&!lr.has(i)&&!gi.has(i.toLowerCase())&&!pi.test(i)}function on(i,e){let t=Object.create(null);if(kn)return t;kn=!0;try{Ei(t,i,e)}finally{kn=!1}return t}function Ei(i,e,t){for(let n of e)if(!(!n||typeof n.id!="string")&&!lr.has(n.id)){if(typeof n.getDiagnostics!="function"){i[n.id]=null;continue}try{let r=n.getDiagnostics();if(r==null)i[n.id]=null;else if(typeof r.then=="function"||r instanceof Promise)i[n.id]={unavailable:!0};else{let s={omitted:0},a=an(r,1,new WeakSet,s);i[n.id]=a!==void 0?a:{unavailable:!0},s.omitted>0&&t?.push(n.id)}}catch{i[n.id]={unavailable:!0}}}t?.sort()}function dr(i){if(i.context?.category&&fi.has(i.context.category))return i.context.category;let e=i.detail||{};return[401,403,451].includes(e.httpStatus)?"access":i.code==="MEDIA_NETWORK_ERROR"||i.code==="SOURCE_LOAD_FAILED"||e.type==="network"?"network":i.code==="MEDIA_DECODE_ERROR"||i.code==="MEDIA_APPEND_ERROR"||i.code==="MEDIA_BUFFER_FULL"||e.type==="media"?"media":i.code==="SOURCE_NOT_SUPPORTED"||i.code==="PLAYLIST_INVALID"||i.code==="PROVIDER_NOT_FOUND"?"source":i.code==="PLAYBACK_FAILED"?"playback":i.code==="PROVIDER_SETUP_FAILED"||i.code==="PLUGIN_SETUP_FAILED"||i.code==="PLUGIN_NOT_FOUND"?"player":e.mediaErrorCode===2?"network":e.mediaErrorCode===3?"media":e.mediaErrorCode===4?"source":"unknown"}function pr(i,e=Ke.MAX_ERRORS){let t=[],n=new Set(Object.values(Ge)),r=e>0?i.slice(-e):[];for(let s of r){let a=n.has(s.code)?s.code:"UNKNOWN_ERROR",c=dr(s),l=!!s.fatal,d=Number.isFinite(s.timestamp)?s.timestamp:Date.now(),y={code:a,category:c,fatal:l,timestamp:d};if(s.detail&&typeof s.detail=="object"){let C={},E=!1;for(let L of mi){let x=s.detail[L];typeof x=="number"&&Number.isFinite(x)&&(C[L]=x,E=!0)}for(let L of vi){let x=s.detail[L];typeof x=="boolean"&&(C[L]=x,E=!0)}E&&(y.detail=C)}t.push(y)}return t}function Ln(i,e,t){if(t||!i)return{playbackState:"destroyed",playing:!1,paused:!1,ended:!1,buffering:!1,seeking:!1,currentTime:null,duration:null,volume:null,muted:null,playbackRate:null,mediaType:null,live:null,seekableRange:null,liveEdge:null,liveLatency:null,dimensions:null,source:null};let n=i.snapshot(),r=Number.isFinite(n.currentTime)?n.currentTime:null,s=Number.isFinite(n.duration)?n.duration:null,a=Number.isFinite(n.volume)?n.volume:null,c=Number.isFinite(n.playbackRate)?n.playbackRate:null,l=null;(n.mediaType==="video"||n.mediaType==="audio")&&(l=n.mediaType);let d=null;n.seekableRange&&typeof n.seekableRange.start=="number"&&typeof n.seekableRange.end=="number"&&Number.isFinite(n.seekableRange.start)&&Number.isFinite(n.seekableRange.end)&&(d={start:n.seekableRange.start,end:n.seekableRange.end});let y=null,C=null;n.live&&(y=typeof n.liveEdge=="boolean"?n.liveEdge:null,C=Number.isFinite(n.liveLatency)?n.liveLatency:null);let E=null;if(e){let x=e.querySelector("video");x&&x.videoWidth>0&&x.videoHeight>0&&(E={width:x.videoWidth,height:x.videoHeight})}let L=null;return n.source&&n.source.src&&(L={hostname:ur(n.source.src),...n.source.type?{type:n.source.type}:{}}),{playbackState:n.playbackState||"idle",playing:!!n.playing,paused:!!n.paused,ended:!!n.ended,buffering:!!n.buffering,seeking:!!n.seeking,currentTime:r,duration:s,volume:a,muted:typeof n.muted=="boolean"?n.muted:!1,playbackRate:c,mediaType:l,live:!!n.live,seekableRange:d,liveEdge:y,liveLatency:C,dimensions:E,source:L}}function Tn(i){let e=Date.now(),t=i.playerVersion;if(i.isDestroyed||!i.stateManager)return{schemaVersion:1,timestamp:e,playerVersion:t,playbackState:Ln(null,null,!0),errors:[],providers:Object.create(null),truncatedProviders:[]};let n=Ln(i.stateManager,i.container,!1),r=i.errorHandler?pr(i.errorHandler.getHistory()):[],s=i.pluginManager?i.pluginManager.getReadyPlugins().filter(l=>l.type==="provider"):[],a=[],c=on(s,a);return{schemaVersion:1,timestamp:e,playerVersion:t,playbackState:n,errors:r,providers:c,truncatedProviders:a}}var Lt=class{constructor(e,t,n,r){this.plugins=new Map;this.initPromises=new Map;this.destroyPromises=new Map;this.initializingStack=new Set;this.eventBus=e,this.stateManager=t,this.logger=n,this.container=r.container}register(e,t){if(this.plugins.has(e.id))throw new Error(`Plugin "${e.id}" is already registered`);this.validatePlugin(e);let n=new kt(e.id,{stateManager:this.stateManager,eventBus:this.eventBus,logger:this.logger,container:this.container,getPlugin:r=>this.getReadyPlugin(r),getProviderDiagnostics:()=>this.getProviderDiagnostics()});this.plugins.set(e.id,{plugin:e,state:"registered",config:t,cleanupFns:[],api:n}),this.logger.info(`Plugin registered: ${e.id}`),this.eventBus.emit("plugin:registered",{name:e.id,type:e.type})}async unregister(e){let t=this.plugins.get(e);t&&(t.state==="ready"&&await this.destroyPlugin(e),this.plugins.delete(e),this.logger.info(`Plugin unregistered: ${e}`))}async initAll(){let e=this.resolveDependencyOrder();for(let t of e)await this.initPlugin(t)}async initPlugin(e){let t=this.plugins.get(e);if(!t)throw new Error(`Plugin "${e}" not found`);let n=this.destroyPromises.get(e);if(n&&await n,t.state==="ready")return;if(this.initializingStack.has(e))throw new Error(`Plugin "${e}" is already initializing (possible circular dependency)`);let r=this.initPromises.get(e);if(r)return r;if(t.state==="initializing"){let a=this.initPromises.get(e);return a||void 0}let s=(async()=>{this.initializingStack.add(e);try{for(let a of t.plugin.dependencies||[]){let c=this.plugins.get(a);if(!c)throw new Error(`Plugin "${e}" depends on missing plugin "${a}"`);c.state!=="ready"&&await this.initPlugin(a)}}finally{this.initializingStack.delete(e)}try{if(t.state="initializing",t.api.restore(),t.plugin.onStateChange){let a=this.stateManager.subscribe(t.plugin.onStateChange.bind(t.plugin));t.api.onDestroy(a)}if(t.plugin.onError){let a=this.eventBus.on("error",c=>{t.plugin.onError?.(c.originalError||new Error(c.message))});t.api.onDestroy(a)}await t.plugin.init(t.api,t.config),t.state="ready",this.logger.info(`Plugin ready: ${e}`),this.eventBus.emit("plugin:active",{name:e})}catch(a){throw t.state="error",t.error=a,t.api.runCleanups(),this.logger.error(`Plugin init failed: ${e}`,{error:a}),this.eventBus.emit("plugin:error",{name:e,error:a}),a}finally{this.initPromises.delete(e)}})();return this.initPromises.set(e,s),s}async destroyAll(){let e=this.resolveDependencyOrder().reverse();for(let t of e){let n=this.destroyPlugin(t);if(this.initPromises.has(t)){n.catch(()=>{});continue}await n}}async destroyPlugin(e){let t=this.destroyPromises.get(e);if(t)return t;let n=this.plugins.get(e);if(!n)return;let r=this.initPromises.get(e);if(!r&&n.state!=="ready")return;let s=(async()=>{if(r)try{await r}catch{}if(n.state!=="ready"){n.api.runCleanups();return}try{await n.plugin.destroy()}catch(a){this.logger.error(`Plugin destroy failed: ${e}`,{error:a})}finally{n.api.runCleanups(),n.state="registered",this.eventBus.emit("plugin:destroyed",{name:e})}})();this.destroyPromises.set(e,s);try{await s}finally{this.destroyPromises.get(e)===s&&this.destroyPromises.delete(e)}}abandonPlugin(e){let t=this.plugins.get(e);return!t||!this.destroyPromises.has(e)?!1:t.api.revoke()}getPlugin(e){let t=this.plugins.get(e);return t?t.plugin:null}getReadyPlugin(e){let t=this.plugins.get(e);return t?.state==="ready"?t.plugin:null}hasPlugin(e){return this.plugins.has(e)}getPluginState(e){return this.plugins.get(e)?.state??null}getPluginIds(){return Array.from(this.plugins.keys())}getReadyPlugins(){return Array.from(this.plugins.values()).filter(e=>e.state==="ready").map(e=>e.plugin)}getPluginsByType(e){return Array.from(this.plugins.values()).filter(t=>t.plugin.type===e).map(t=>t.plugin)}getProviderDiagnostics(){let e=this.getReadyPlugins().filter(t=>t.type==="provider");return on(e)}selectProvider(e){let t=this.getPluginsByType("provider");for(let n of t){let r=n.canPlay;if(typeof r=="function"&&r(e))return n}return null}resolveDependencyOrder(){let e=new Set,t=new Set,n=[],r=(s,a=[])=>{if(e.has(s))return;if(t.has(s)){let l=[...a,s].join(" -> ");throw new Error(`Circular dependency detected: ${l}`)}let c=this.plugins.get(s);if(c){t.add(s);for(let l of c.plugin.dependencies||[])this.plugins.has(l)&&r(l,[...a,s]);t.delete(s),e.add(s),n.push(s)}};for(let s of this.plugins.keys())r(s);return n}validatePlugin(e){if(!e.id||typeof e.id!="string")throw new Error("Plugin must have a valid id");if(!e.name||typeof e.name!="string")throw new Error(`Plugin "${e.id}" must have a valid name`);if(!e.version||typeof e.version!="string")throw new Error(`Plugin "${e.id}" must have a valid version`);if(!e.type||typeof e.type!="string")throw new Error(`Plugin "${e.id}" must have a valid type`);if(typeof e.init!="function")throw new Error(`Plugin "${e.id}" must have an init() method`);if(typeof e.destroy!="function")throw new Error(`Plugin "${e.id}" must have a destroy() method`)}};function xn(i){return i.querySelector("video")}function Qe(i){let e=document,t=e.fullscreenElement??e.webkitFullscreenElement??null;return t&&i.contains(t)?!0:!!xn(i)?.webkitDisplayingFullscreen}async function je(i){let e=i;if(e.requestFullscreen){await e.requestFullscreen();return}if(e.webkitRequestFullscreen){await e.webkitRequestFullscreen();return}let t=xn(i);if(t?.webkitEnterFullscreen){t.webkitEnterFullscreen();return}throw new Error("Fullscreen is not supported")}async function Ye(i){let e=xn(i);if(e?.webkitDisplayingFullscreen){e.webkitExitFullscreen?.();return}let t=document;if(t.exitFullscreen){await t.exitFullscreen();return}t.webkitExitFullscreen&&await t.webkitExitFullscreen()}var wi=":redacted",Si=/^[0-9a-fA-F]{32,}$/,ki=/^[A-Za-z0-9-]+$/;function Li(i){try{return decodeURIComponent(i)}catch{return i}}function Ti(i){if(Si.test(i))return!0;let e=i.split("_");return e.length<3||!e.every(t=>ki.test(t))?!1:e.some(t=>/^[0-9a-fA-F]{16,}$/.test(t)||t.length>=20&&/[A-Za-z]/.test(t)&&/[0-9]/.test(t))}function Z(i){if(i)try{let e=new URL(i);if(e.protocol!=="http:"&&e.protocol!=="https:")return;let t=e.pathname.split("/").map(n=>Ti(Li(n))?wi:n).join("/");return`${e.origin}${t}`}catch{return}}var hr=1e4,ln=class{constructor(e){this._currentProvider=null;this.destroyed=!1;this.seekingWhilePlaying=!1;this.seekResumeTimeout=null;this.initialSrcLoaded=!1;this.loadGeneration=0;this.requestedSource=null;this.providerTeardown=null;this.teardownWaits=new Set;this.pendingRecoveryAutoplay=null;this.playbackCommands=0;this.lastPlaybackCommand=null;this.pendingUnload=null;this.listenersWired=!1;this.readyEmitted=!1;this.fullscreenAnnounced=!1;this.unwireFullscreen=null;this.destroyPromise=null;this.initializing=null;if(typeof e.container=="string"){let t=document.querySelector(e.container);if(!t||!(t instanceof HTMLElement))throw new Error(`ScarlettPlayer: container not found: ${e.container}`);this.container=t}else if(e.container instanceof HTMLElement)this.container=e.container;else throw new Error("ScarlettPlayer requires a valid HTMLElement container or CSS selector");if(this.initialSrc=e.src,this.eventBus=new Et,this.stateManager=new bt({autoplay:e.autoplay??!1,loop:e.loop??!1,volume:e.volume??1,muted:e.muted??!1,poster:e.poster??""}),this.logger=new wt({level:e.logLevel??"warn",scope:"ScarlettPlayer"}),this.errorHandler=new St(this.eventBus,this.logger),this.pluginManager=new Lt(this.eventBus,this.stateManager,this.logger,{container:this.container}),this.eventBus.on("error",t=>{this.stateManager.set("error",t)}),this.eventBus.on("media:loaded",()=>{this.stateManager.set("error",null)}),this.eventBus.on("media:error",({error:t})=>{this.errorHandler.record(t,{channel:"media:error"})}),this.wireFullscreenListeners(),e.plugins)for(let t of e.plugins)this.pluginManager.register(t);this.logger.info("ScarlettPlayer constructed",{autoplay:e.autoplay,plugins:e.plugins?.length??0})}ensureInitialized(){return this.initializing?this.initializing:(this.initializing=this.runInitialization().finally(()=>{this.initializing=null}),this.initializing)}async runInitialization(){for(let e of this.pluginManager.getPluginIds()){if(this.destroyed)return;let t=this.pluginManager.getPlugin(e);!t||t.type==="provider"||this.pluginManager.getPluginState(e)==="registered"&&await this.pluginManager.initPlugin(e)}this.destroyed||(this.wireLifecycleListeners(),this.readyEmitted||(this.readyEmitted=!0,this.eventBus.emit("player:ready",void 0)))}wireLifecycleListeners(){this.listenersWired||(this.listenersWired=!0,this.eventBus.on("live:seektolive",()=>{this.destroyed||this.seekToLive()}),this.eventBus.on("media:load-request",async({src:e,autoplay:t})=>{this.stateManager.getValue("chromecastActive")||await this.load(e,{autoplay:t!==!1})}),this.eventBus.on("error:recovered",()=>{let e=this.pendingRecoveryAutoplay;!e||this.destroyed||(this.pendingRecoveryAutoplay=null,e.generation===this.loadGeneration&&(!e.shouldPlay||!this.stateManager.getValue("paused")||this.play().catch(t=>{this.logger.warn("Autoplay after recovery failed",{error:t?.message})})))}),this.eventBus.on("error:retry",async({src:e})=>{let t=this.stateManager.getValue("live"),n=this.stateManager.getValue("currentTime");await this.load(e),!this.destroyed&&(this.stateManager.getValue("error")||(t?this.seekToLive():n>0&&this.seek(n),!this.destroyed&&await this.play()))}))}async init(){this.checkDestroyed(),await this.ensureInitialized(),this.initialSrc&&!this.initialSrcLoaded&&(this.initialSrcLoaded=!0,await this.load(this.initialSrc))}async load(e,t){this.checkDestroyed(),this.initialSrcLoaded=!0;let n=++this.loadGeneration;this.requestedSource=e,this.pendingRecoveryAutoplay=null;let r=this.playbackCommands;try{if(this.logger.info("Loading source",{source:Z(e)}),this.stateManager.update({playing:!1,paused:!0,ended:!1,buffering:!0,currentTime:0,duration:0,bufferedAmount:0,playbackState:"loading",error:null,live:!1}),this._currentProvider){let c=this._currentProvider.id;this.logger.info("Destroying previous provider",{provider:c}),await this.waitForTeardown(this.pluginManager.destroyPlugin(c),c),this._currentProvider=null}if(this.providerTeardown&&await this.waitForTeardown(this.providerTeardown.promise,this.providerTeardown.providerId),await this.ensureInitialized(),n!==this.loadGeneration){this.logger.info("Load superseded by newer load call",{source:Z(e)});return}let s=this.pluginManager.selectProvider(e);if(!s){this.errorHandler.throw("PROVIDER_NOT_FOUND",`No provider found for source: ${e}`,{fatal:!0,context:{source:e}});return}if(this._currentProvider=s,this.logger.info("Provider selected",{provider:s.id}),await this.pluginManager.initPlugin(s.id),n!==this.loadGeneration){this.logger.info("Load superseded by newer load call",{source:Z(e)});return}if(this.stateManager.set("source",{src:e,type:this.detectMimeType(e)}),typeof s.loadSource=="function"&&await s.loadSource(e),n!==this.loadGeneration){this.logger.info("Load superseded by newer load call",{source:Z(e)});return}(t?.autoplay??this.stateManager.getValue("autoplay"))&&await this.play()}catch(s){if(n===this.loadGeneration){let a=this.playbackCommands!==r;this.pendingRecoveryAutoplay={generation:n,shouldPlay:a?this.lastPlaybackCommand==="play":!!(t?.autoplay??this.stateManager.getValue("autoplay"))},this.stateManager.getValue("error")?this.logger.error("Load failed",{source:Z(e),error:s.message}):this.errorHandler.handle(s,{operation:"load",source:Z(e)})}}}async unload(){if(this.checkDestroyed(),this.pendingUnload&&this.pendingUnload.generation===this.loadGeneration)return this.pendingUnload.promise;let e=this._currentProvider,t=this.requestedSource;if(!e&&t===null&&!this.providerTeardown)return;let n=++this.loadGeneration;this.pendingRecoveryAutoplay=null;let r=this.runUnload(n,e,t),s={generation:n,promise:r};this.pendingUnload=s;try{await r}finally{this.pendingUnload===s&&(this.pendingUnload=null)}}async runUnload(e,t,n){if(this.logger.info("Unloading source"),this._currentProvider=null,this.requestedSource=null,this.seekingWhilePlaying=!1,this.seekResumeTimeout!==null&&(clearTimeout(this.seekResumeTimeout),this.seekResumeTimeout=null),t){let s=this.pluginManager.destroyPlugin(t.id).catch(c=>{this.logger.error("Error destroying provider during unload",{provider:t.id,error:c.message})}),a={promise:s,providerId:t.id};this.providerTeardown=a;try{await this.waitForTeardown(s,t.id)}finally{this.providerTeardown===a&&(this.providerTeardown=null)}}else this.providerTeardown&&await this.waitForTeardown(this.providerTeardown.promise,this.providerTeardown.providerId);if(e!==this.loadGeneration)return;let r=this.stateManager.getValue("lowLatencyMode");this.stateManager.update({source:null,playbackState:"idle",playing:!1,paused:!0,ended:!1,buffering:!1,waiting:!1,seeking:!1,currentTime:0,duration:0,buffered:null,bufferedAmount:0,error:null,mediaType:"unknown",qualities:[],currentQuality:null,audioTracks:[],currentAudioTrack:null,textTracks:[],currentTextTrack:null,live:!1,liveEdge:!1,seekableRange:null,liveLatency:0,lowLatencyMode:!1}),r&&this.eventBus.emit("live:lowlatency",{enabled:!1}),this.logger.info("Source unloaded"),this.eventBus.emit("source:unloaded",{src:n})}async waitForTeardown(e,t){let n,r,s=new Promise(a=>{r=a,n=setTimeout(()=>{this.logger.warn(`Provider teardown did not settle within ${hr} ms: its init() or destroy() is still pending; cutting it off and going ahead. A load() that needs this provider again still waits for it`,{provider:t}),this.isolateProvider(t),a()},hr)});this.teardownWaits.add(r);try{await Promise.race([e,s])}finally{clearTimeout(n),this.teardownWaits.delete(r)}}isolateProvider(e){if(this.pluginManager.abandonPlugin(e))for(let t of Array.from(this.container.querySelectorAll("video, audio"))){try{t.pause()}catch{}t.remove()}}async play(){this.checkDestroyed(),this.playbackCommands++,this.lastPlaybackCommand="play",this.pendingRecoveryAutoplay&&(this.pendingRecoveryAutoplay.shouldPlay=!0);try{this.logger.debug("Play requested"),this.eventBus.emit("playback:play",void 0)}catch(e){this.errorHandler.handle(e,{operation:"play"})}}pause(){this.checkDestroyed(),this.playbackCommands++,this.lastPlaybackCommand="pause",this.pendingRecoveryAutoplay&&(this.pendingRecoveryAutoplay.shouldPlay=!1);try{this.logger.debug("Pause requested"),this.seekingWhilePlaying=!1,this.seekResumeTimeout!==null&&(clearTimeout(this.seekResumeTimeout),this.seekResumeTimeout=null),this.eventBus.emit("playback:pause",void 0)}catch(e){this.errorHandler.handle(e,{operation:"pause"})}}seek(e){if(this.checkDestroyed(),!Number.isFinite(e)){this.logger.warn("Invalid seek time",{time:e});return}try{this.logger.debug("Seek requested",{time:e}),this.stateManager.getValue("playing")&&(this.seekingWhilePlaying=!0),this.seekResumeTimeout!==null&&(clearTimeout(this.seekResumeTimeout),this.seekResumeTimeout=null),this.eventBus.emit("playback:seeking",{time:e}),this.stateManager.set("currentTime",e),this.seekingWhilePlaying&&(this.seekResumeTimeout=setTimeout(()=>{this.seekingWhilePlaying&&this.stateManager.getValue("playing")&&(this.logger.debug("Resuming playback after seek"),this.seekingWhilePlaying=!1,this.eventBus.emit("playback:play",void 0)),this.seekResumeTimeout=null},300))}catch(t){this.errorHandler.handle(t,{operation:"seek",time:e})}}setVolume(e){this.checkDestroyed();let t=Math.max(0,Math.min(1,e));this.stateManager.set("volume",t),this.eventBus.emit("volume:change",{volume:t,muted:this.stateManager.getValue("muted")})}setMuted(e){this.checkDestroyed(),this.stateManager.set("muted",e),this.eventBus.emit("volume:mute",{muted:e})}setPlaybackRate(e){this.checkDestroyed();let t=Math.max(.0625,Math.min(16,e));this.stateManager.set("playbackRate",t),this.eventBus.emit("playback:ratechange",{rate:t})}setAutoplay(e){this.checkDestroyed(),this.stateManager.set("autoplay",e),this.logger.debug("Autoplay set",{autoplay:e})}setPoster(e){this.checkDestroyed(),this.stateManager.set("poster",e),this.logger.debug("Poster set",{poster:Z(e)})}on(e,t){return this.checkDestroyed(),this.eventBus.on(e,t)}once(e,t){return this.checkDestroyed(),this.eventBus.once(e,t)}getPlugin(e){return this.checkDestroyed(),this.pluginManager.getPlugin(e)}registerPlugin(e){this.checkDestroyed(),this.pluginManager.register(e)}getState(){return this.checkDestroyed(),this.stateManager.snapshot()}subscribeToState(e){return this.checkDestroyed(),this.stateManager.subscribe(e)}getQualities(){if(this.checkDestroyed(),!this._currentProvider)return[];let e=this._currentProvider;return typeof e.getLevels=="function"?e.getLevels():[]}setQuality(e){if(this.checkDestroyed(),!this._currentProvider){this.logger.warn("No provider available for quality change");return}let t=this._currentProvider;if(typeof t.setLevel=="function"){if(e!==-1){let n=this.getQualities();if(n.length>0&&(e<0||e>=n.length)){this.logger.warn(`Invalid quality index: ${e} (available: ${n.length})`);return}}t.setLevel(e),this.eventBus.emit("quality:change",{quality:e===-1?"auto":`level-${e}`,auto:e===-1})}}getCurrentQuality(){if(this.checkDestroyed(),!this._currentProvider)return-1;let e=this._currentProvider;return typeof e.getCurrentLevel=="function"?e.getCurrentLevel():-1}wireFullscreenListeners(){let e=()=>{this.fullscreenAnnounced=!0,this.setFullscreenState(Qe(this.container))};document.addEventListener("fullscreenchange",e),document.addEventListener("webkitfullscreenchange",e),this.container.addEventListener("webkitbeginfullscreen",e,!0),this.container.addEventListener("webkitendfullscreen",e,!0),this.unwireFullscreen=()=>{document.removeEventListener("fullscreenchange",e),document.removeEventListener("webkitfullscreenchange",e),this.container.removeEventListener("webkitbeginfullscreen",e,!0),this.container.removeEventListener("webkitendfullscreen",e,!0)}}setFullscreenState(e){this.stateManager.getValue("fullscreen")!==e&&(this.stateManager.set("fullscreen",e),this.eventBus.emit("fullscreen:change",{fullscreen:e}))}async requestFullscreen(){this.checkDestroyed(),this.fullscreenAnnounced=!1;try{await je(this.container),this.fullscreenAnnounced||(this.stateManager.set("fullscreen",!0),this.eventBus.emit("fullscreen:change",{fullscreen:!0}))}catch(e){this.logger.error("Fullscreen request failed",{error:e})}}async exitFullscreen(){this.checkDestroyed(),this.fullscreenAnnounced=!1;try{await Ye(this.container),this.fullscreenAnnounced||(this.stateManager.set("fullscreen",!1),this.eventBus.emit("fullscreen:change",{fullscreen:!1}))}catch(e){this.logger.error("Exit fullscreen failed",{error:e})}}async toggleFullscreen(){this.fullscreen?await this.exitFullscreen():await this.requestFullscreen()}requestAirPlay(){this.checkDestroyed();let e=this.pluginManager.getPlugin("airplay");e&&typeof e.showPicker=="function"?e.showPicker():this.logger.warn("AirPlay plugin not available")}async requestChromecast(){this.checkDestroyed();let e=this.pluginManager.getPlugin("chromecast");e&&typeof e.requestSession=="function"?await e.requestSession():this.logger.warn("Chromecast plugin not available")}stopCasting(){this.checkDestroyed();let e=this.pluginManager.getPlugin("airplay");e&&typeof e.stop=="function"&&e.stop();let t=this.pluginManager.getPlugin("chromecast");t&&typeof t.stopSession=="function"&&t.stopSession()}seekToLive(){if(this.checkDestroyed(),!this.stateManager.getValue("live")){this.logger.warn("Not a live stream");return}if(this._currentProvider){let r=this._currentProvider;if(typeof r.getLiveInfo=="function"){let s=r.getLiveInfo();if(s?.liveSyncPosition!==void 0){this.seek(s.liveSyncPosition);return}}}let t=this.stateManager.getValue("seekableRange");if(t?.end!==void 0){this.seek(t.end);return}let n=this.stateManager.getValue("duration");Number.isFinite(n)&&n>0&&this.seek(n)}destroy(){return this.destroyPromise?this.destroyPromise:this.destroyed?Promise.resolve():(this.destroyPromise=(async()=>{this.logger.info("Destroying player"),this.destroyed=!0,this.loadGeneration++,this.pendingRecoveryAutoplay=null;for(let e of this.teardownWaits)e();this.teardownWaits.clear(),this.seekResumeTimeout!==null&&(clearTimeout(this.seekResumeTimeout),this.seekResumeTimeout=null),this.unwireFullscreen?.(),this.unwireFullscreen=null,this.eventBus.emit("player:destroy",void 0);try{await this.pluginManager.destroyAll()}catch(e){this.logger.error("Error during plugin destruction",e)}this.eventBus.destroy(),this.stateManager.destroy(),this.logger.info("Player destroyed")})(),this.destroyPromise)}getDiagnostics(){return Tn({stateManager:this.stateManager,errorHandler:this.errorHandler,pluginManager:this.pluginManager,container:this.container,isDestroyed:this.destroyed,playerVersion:Sn})}get playing(){return this.stateManager.getValue("playing")}get paused(){return this.stateManager.getValue("paused")}get currentTime(){return this.stateManager.getValue("currentTime")}get duration(){return this.stateManager.getValue("duration")}get volume(){return this.stateManager.getValue("volume")}get muted(){return this.stateManager.getValue("muted")}get playbackRate(){return this.stateManager.getValue("playbackRate")}get bufferedAmount(){return this.stateManager.getValue("bufferedAmount")}get currentProvider(){return this._currentProvider}get fullscreen(){return this.stateManager.getValue("fullscreen")}get live(){return this.stateManager.getValue("live")}get autoplay(){return this.stateManager.getValue("autoplay")}get poster(){return this.stateManager.getValue("poster")}checkDestroyed(){if(this.destroyed)throw new Error("Cannot call methods on destroyed player")}detectMimeType(e){let t=e;try{t=new URL(e).pathname}catch{let r=e.split("?")[0]??e;t=r.split("#")[0]??r}switch(t.split(".").pop()?.toLowerCase()??""){case"m3u8":return"application/x-mpegURL";case"mpd":return"application/dash+xml";case"mp4":case"m4v":return"video/mp4";case"webm":return"video/webm";case"ogg":case"ogv":return"video/ogg";case"mov":return"video/quicktime";case"mkv":return"video/x-matroska";case"mp3":return"audio/mpeg";case"wav":return"audio/wav";case"flac":return"audio/flac";case"aac":case"m4a":return"audio/mp4";default:return"video/mp4"}}};async function Pn(i){let e=new ln(i);return await e.init(),e}function Mn(i){return i<10?`0${i}`:`${i}`}function _e(i){if(!isFinite(i)||isNaN(i))return"0:00";let e=Math.abs(i),t=Math.floor(e/3600),n=Math.floor(e%3600/60),r=Math.floor(e%60),s=i<0?"-":"";return t>0?`${s}${t}:${Mn(n)}:${Mn(r)}`:`${s}${n}:${Mn(r)}`}function $e(i){return!Number.isFinite(i)||i<=0?"LIVE":`-${_e(i)}`}var Tt={play:"M8 5v14l11-7z",volumeHigh:"M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z",volumeMuted:"M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"};var cn=new Map;function Cn(i,e){if(typeof document>"u")return()=>{};let t=document.getElementById(i),n=cn.get(i);(!n||!t)&&(n={generation:(n?.generation??0)+1,holders:0,element:t},cn.set(i,n)),n.holders+=1;let{generation:r}=n;if(!t){let a=document.createElement("style");a.id=i,a.textContent=e,document.head.appendChild(a),n.element=a}let s=!1;return()=>{if(s)return;s=!0;let a=cn.get(i);!a||a.generation!==r||(a.holders-=1,!(a.holders>0)&&(cn.delete(i),a.element?.remove()))}}var _n={};ii(_n,{createHlsInstance:()=>Ri,describeSupport:()=>Mi,getHlsConstructor:()=>Hi,isHLSSupported:()=>Pi,isHlsJsSupported:()=>fr,loadHlsJs:()=>Ai,resetLoader:()=>Di,supportsNativeHLS:()=>gr});var me=null,dt=null,xi=["application/vnd.apple.mpegurl","application/x-mpegURL"];function gr(){if(typeof document>"u")return!1;let i=document.createElement("video");return xi.some(e=>i.canPlayType(e)!=="")}function fr(){return me?me.isSupported():typeof window>"u"?!1:!!(window.MediaSource||window.WebKitMediaSource)}function Pi(){return gr()||fr()}function Mi(){let i=typeof document>"u"?null:document.createElement("video"),e=n=>i?i.canPlayType(n):"",t=typeof window>"u"?{}:window;return{canPlayType:{"application/vnd.apple.mpegurl":e("application/vnd.apple.mpegurl"),"application/x-mpegURL":e("application/x-mpegURL")},MediaSource:typeof t.MediaSource,ManagedMediaSource:typeof t.ManagedMediaSource,WebKitMediaSource:typeof t.WebKitMediaSource,hlsJsLoaded:me!==null,hlsJsSupported:me?me.isSupported():null,userAgent:typeof navigator>"u"?"":navigator.userAgent}}var Ci=1e3;async function _i(i){try{return await i()}catch{return await new Promise(e=>setTimeout(e,Ci)),i()}}async function Ai(){return me||dt||(dt=(async()=>{try{if(me=(await _i(()=>import("./hls-SXYGB37P.js"))).default,!me.isSupported())throw new Error("hls.js is not supported in this browser");return me}catch(i){throw dt=null,new Error(`Failed to load hls.js: ${i instanceof Error?i.message:"Unknown error"}`)}})(),dt)}function Ri(i){if(!me)throw new Error("hls.js is not loaded. Call loadHlsJs() first.");return new me(i)}function Hi(){return me}function Di(){me=null,dt=null}function Xe(i){if(i.name)return i.name;if(i.height){let e={2160:"4K",1440:"1440p",1080:"1080p",720:"720p",480:"480p",360:"360p",240:"240p",144:"144p"},t=Object.keys(e).map(Number).sort((n,r)=>Math.abs(n-i.height)-Math.abs(r-i.height))[0];return Math.abs(t-i.height)<=20?e[t]:`${i.height}p`}return i.bitrate?Ii(i.bitrate):"Unknown"}function Ii(i){return i>=1e6?`${(i/1e6).toFixed(1)} Mbps`:i>=1e3?`${Math.round(i/1e3)} Kbps`:`${i} bps`}function mr(i,e){return i.map((t,n)=>({index:n,width:t.width||0,height:t.height||0,bitrate:t.bitrate||0,label:Xe(t),codec:t.codecSet}))}function vr(i){if(i!==void 0&&i>0)return i;let t=navigator.connection;if(t?.downlink&&t.downlink>0){let n=t.downlink*1e6;return Math.round(n*.85)}return 5e5}function Ae(i){return typeof i=="number"&&Number.isFinite(i)?i:null}function Ni(i){if(!i)return null;let e=Ae(i.fragmentStart)??Ae(i.fragments?.[0]?.start)??0,t=Ae(i.totalduration),n=Ae(i.edge)??(t===null?null:e+t);return n===null?null:{start:e,end:n}}function yr(i){let e=i?.seekable;if(!e||e.length===0)return null;let t=e.start(0),n=e.end(e.length-1);return!Number.isFinite(t)||!Number.isFinite(n)?null:{start:t,end:n}}function Oi(i){if(!i)return null;let e=Ae(i.targetduration);return Ae(i.partHoldBack)??Ae(i.holdBack)??(e!==null?e*3:null)}function Fi(i,e){let t=Ae(i?.targetduration),n=t!==null?t/2:e/2;return Math.max(1.5,Ae(i?.partTarget)??n)}function Je(i){if(i.kind==="hls"){let{hls:a,details:c}=i,l=a.media,d=Ni(c)??yr(l),y=Ae(a.targetLatency)??Oi(c)??3,C=Ae(a.latency)??(d&&l?Math.max(0,d.end-l.currentTime):null);if(C===null&&d===null)return null;let E=C??0;return{latency:E,targetLatency:y,atEdge:E<=y+Fi(c,y),seekableRange:d,lowLatency:i.lowLatencyRequested!==!1&&(!!c?.partList?.length||c?.canBlockReload===!0)}}let{media:e}=i,t=yr(e);if(!t)return null;let n=i.targetLatency??3,r=i.targetLatency===void 0?7:Math.max(1.5,i.targetLatency/2),s=Math.max(0,t.end-e.currentTime);return{latency:s,targetLatency:n,atEdge:s<=n+r,seekableRange:t,lowLatency:i.lowLatency===!0}}function An(i,e){if(!e)return;let t=i.getState("liveLatency");Math.abs(t-e.latency)>.05&&(i.setState("liveLatency",e.latency),i.emit("live:latency",{latency:e.latency})),i.getState("liveEdge")!==e.atEdge&&(i.setState("liveEdge",e.atEdge),i.emit("live:edgechange",{atEdge:e.atEdge}));let n=e.seekableRange;if(n){let r=i.getState("seekableRange");(!r||Math.abs(r.start-n.start)>.05||Math.abs(r.end-n.end)>.05)&&(i.setState("seekableRange",{start:n.start,end:n.end}),i.emit("live:seekablerange",{start:n.start,end:n.end}))}i.getState("lowLatencyMode")!==e.lowLatency&&(i.setState("lowLatencyMode",e.lowLatency),i.emit("live:lowlatency",{enabled:e.lowLatency}))}function xt(i){i.getState("lowLatencyMode")&&(i.setState("lowLatencyMode",!1),i.emit("live:lowlatency",{enabled:!1})),i.setState("liveLatency",0),i.setState("liveEdge",!1),i.setState("seekableRange",null)}var Rn={NETWORK_ERROR:"networkError",MEDIA_ERROR:"mediaError",KEY_SYSTEM_ERROR:"keySystemError",MUX_ERROR:"muxError",OTHER_ERROR:"otherError"};function Bi(i){switch(i){case Rn.NETWORK_ERROR:return"network";case Rn.MEDIA_ERROR:return"media";case Rn.MUX_ERROR:return"mux";default:return"other"}}function Vi(i){let e=i.frag,t=i.response,n=i.context;return{type:Bi(i.type),details:i.details||"Unknown error",fatal:i.fatal||!1,url:i.url??e?.url??t?.url??n?.url,reason:i.reason,response:i.response}}function Ui(i){return`audio-${i}`}function Er(i){if(!i)return-1;let e=/^audio-(0|[1-9]\d*)$/.exec(i);return e?Number.parseInt(e[1],10):-1}function zi(i,e,t){return{id:Ui(e),label:i.name||i.lang||`Audio ${e+1}`,language:i.lang,active:t}}function br(i,e){if(!i||typeof i!="object")return null;let{type:t,stats:n}=i;if(t!=="main"&&t!=="audio"&&t!=="subtitle")return null;let r=n?.loading?.start,s=n?.loading?.end,a=n?.loaded;return typeof r!="number"||!Number.isFinite(r)||typeof s!="number"||!Number.isFinite(s)||s<r||typeof a!="number"||!Number.isFinite(a)||a<0?null:{durationMs:s-r,bytes:a,ok:e,kind:t}}function wr(i,e,t){let n=[],r=(c,l)=>{i.on(c,l),n.push({event:c,handler:l})};r("hlsManifestParsed",(c,l)=>{e.logger.debug("HLS manifest parsed",{levels:l.levels.length});let d=l.levels.map((y,C)=>({id:`level-${C}`,label:Xe(y),width:y.width,height:y.height,bitrate:y.bitrate,active:C===i.currentLevel}));e.setState("qualities",d),e.emit("quality:levels",{levels:d.map(y=>({id:y.id,label:y.label}))}),t.onManifestParsed?.(l.levels,l)}),r("hlsLevelSwitched",(c,l)=>{let d=i.levels[l.level],y=t.getIsAutoQuality?.()??i.autoLevelEnabled;if(e.logger.debug("HLS level switched",{level:l.level,height:d?.height,auto:y}),d){let C=y?`Auto (${Xe(d)})`:Xe(d);e.setState("currentQuality",{id:y?"auto":`level-${l.level}`,label:C,width:d.width,height:d.height,bitrate:d.bitrate,active:!0})}e.emit("quality:change",{quality:d?`level-${l.level}`:"auto",auto:y}),t.onLevelSwitched?.(l.level)});let s=(c,l)=>{let d=c.map((y,C)=>zi(y,C,C===l));e.setState("audioTracks",d),e.setState("currentAudioTrack",d[l]??null)};r("hlsAudioTracksUpdated",(c,l)=>{let d=l.audioTracks??[];e.logger.debug("HLS audio tracks updated",{tracks:d.length}),s(d,i.audioTrack),t.onAudioTracksUpdated?.(d)}),r("hlsAudioTrackSwitched",(c,l)=>{e.logger.debug("HLS audio track switched",{id:l.id}),s(i.audioTracks??[],l.id),t.onAudioTrackSwitched?.(l.id)});let a=0;return r("hlsFragLoaded",(c,l)=>{let d=br(l?.frag,!0);d&&e.emit("media:segment",d);let y=Date.now();y-a>=2e3&&i.bandwidthEstimate&&(a=y,e.setState("bandwidth",Math.round(i.bandwidthEstimate))),t.onFragLoaded?.()}),r("hlsFragBuffered",()=>{e.setState("buffering",!1),t.onBufferUpdate?.(),t.onFragBuffered?.()}),r("hlsFragLoading",()=>{e.setState("buffering",!0)}),r("hlsLevelLoaded",(c,l)=>{l.details&&t.onPlaylistDetails?.(l.details),l.details?.live!==void 0&&(e.setState("live",l.details.live),l.details.live?(t.onLevelDetails?.(l.details),An(e,Je({kind:"hls",hls:i,details:l.details,lowLatencyRequested:t.isLowLatencyRequested?.()??!0}))):xt(e),t.onLiveUpdate?.())}),r("hlsError",(c,l)=>{let d=Vi(l);if(!d.fatal&&(d.details==="fragLoadError"||d.details==="fragLoadTimeOut")){let C=br(l.frag,!1);C&&e.emit("media:segment",C)}!d.fatal&&(d.details?.includes("bufferStalledError")||l.reason?.includes("buffer holes"))?e.logger.debug(`HLS buffer recovery: ${d.reason||d.details}`,{details:d.details,reason:d.reason}):d.fatal?e.logger.error(`HLS fatal error: ${d.details} (type=${d.type})`,{type:d.type,details:d.details,status:d.response?.code,url:Z(d.url)}):e.logger.warn(`HLS error: ${d.details} (type=${d.type}, fatal=${d.fatal})`,{type:d.type,details:d.details,fatal:d.fatal,status:d.response?.code,url:Z(d.url)}),t.onError?.(d)}),()=>{for(let{event:c,handler:l}of n)i.off(c,l);n.length=0,e.setState("audioTracks",[]),e.setState("currentAudioTrack",null)}}function Hn(i,e,t,n,r){let s=[],a=null,c=null,l=i.currentTime,d=(E,L)=>{let x=V=>{E==="timeupdate"&&i.currentTime!==l&&(l=i.currentTime,c=Date.now()),E!=="error"&&(a=E),L(V)};i.addEventListener(E,x),s.push({event:E,handler:x})},y=()=>{i.ended||!e.getState("ended")||(e.setState("ended",!1),e.setState("playbackState",i.paused?"paused":"playing"))};d("play",()=>{e.setState("paused",!1),y()}),d("playing",()=>{e.setState("playing",!0),e.setState("paused",!1),e.setState("waiting",!1),e.setState("buffering",!1),e.setState("playbackState","playing"),y(),n&&(n.corePauseRequested=!1),n?.corePlayRequested?n.corePlayRequested=!1:e.emit("playback:play",void 0)}),d("pause",()=>{e.setState("playing",!1),e.setState("paused",!0),e.setState("playbackState","paused"),n&&(n.corePlayRequested=!1),n?.corePauseRequested?n.corePauseRequested=!1:e.emit("playback:pause",void 0)}),d("ended",()=>{e.setState("playing",!1),e.setState("ended",!0),e.setState("playbackState","ended"),e.emit("playback:ended",void 0)}),d("timeupdate",()=>{e.setState("currentTime",i.currentTime),e.emit("playback:timeupdate",{currentTime:i.currentTime}),(e.getState("live")||!Number.isFinite(i.duration))&&An(e,t?t():Je({kind:"media",media:i}))}),d("durationchange",()=>{let E=i.duration;Number.isNaN(E)?e.setState("duration",0):Number.isFinite(E)?(r?.native&&e.getState("live")===!0&&(e.setState("live",!1),xt(e),e.logger.info("Native live stream ended (finite duration)")),e.setState("duration",E||0)):(e.setState("live",!0),e.setState("duration",0)),e.emit("media:loadedmetadata",{duration:e.getState("duration")})}),d("waiting",()=>{e.setState("waiting",!0),e.setState("buffering",!0),e.emit("media:waiting",void 0)}),d("canplay",()=>{e.setState("waiting",!1),e.setState("playbackState","ready"),e.emit("media:canplay",void 0)}),d("canplaythrough",()=>{e.setState("buffering",!1),e.emit("media:canplaythrough",void 0)}),d("progress",()=>{if(i.buffered.length>0){let E=i.buffered.end(i.buffered.length-1),L=i.duration>0?E/i.duration:0;e.setState("bufferedAmount",L),e.setState("buffered",i.buffered),e.emit("media:progress",{buffered:L})}}),d("seeking",()=>{e.setState("currentTime",i.currentTime),e.setState("seeking",!0),y()}),d("seeked",()=>{e.setState("seeking",!1),e.emit("playback:seeked",{time:i.currentTime})}),d("volumechange",()=>{e.setState("volume",i.volume),e.setState("muted",i.muted),e.emit("volume:change",{volume:i.volume,muted:i.muted})}),d("ratechange",()=>{e.setState("playbackRate",i.playbackRate),e.emit("playback:ratechange",{rate:i.playbackRate})}),d("loadedmetadata",()=>{e.setState("duration",i.duration)}),d("error",()=>{let E=i.error;if(E){if(E.code===4&&i.networkState===3&&!i.currentSrc&&!i.getAttribute("src")){e.logger.debug("Video element released its source (not a playback error)",{code:E.code,readyState:i.readyState});return}let L=null;if(E.code===4&&i.readyState===0){let U=r?.reload?.()??null;if(U){if(!U.report){e.logger.info("Native reload failed (not reported)",{phase:U.phase,attempt:U.attempt,code:E.code,networkState:i.networkState,currentSrcSet:!!i.currentSrc,msSinceProgress:c===null?void 0:Date.now()-c,lastEvent:a??void 0,visibility:typeof document<"u"?document.visibilityState:void 0});return}L={reconnecting:!0,attempts:U.attempt}}}e.logger.error("Video element error",{code:E.code,message:E.message});let x=E.code===4?"Media source not supported":E.code===2?"Media network error":"Video playback error",V=new Error(E.message||x);typeof E.code=="number"&&E.code>0&&Object.assign(V,{code:E.code,detail:{mediaErrorCode:E.code,networkState:i.networkState,readyState:i.readyState,...L}}),e.emit("media:error",{error:V})}}),d("enterpictureinpicture",()=>{e.setState("pip",!0),e.logger.debug("PiP: entered (standard)")}),d("leavepictureinpicture",()=>{e.setState("pip",!1),e.logger.debug("PiP: exited (standard)"),(!i.paused||e.getState("playing"))&&i.play().catch(()=>{})});let C=i;if("webkitPresentationMode"in i){let E=C.webkitPresentationMode;d("webkitpresentationmodechanged",()=>{let L=C.webkitPresentationMode,x=E==="picture-in-picture"&&L==="inline";E=L;let V=L==="picture-in-picture";e.setState("pip",V),e.logger.debug(`PiP: mode changed to ${L} (webkit)`),x&&i.paused&&i.play().catch(()=>{})})}return()=>{for(let{event:E,handler:L}of s)i.removeEventListener(E,L);s.length=0}}var Ki=["loadedmetadata","loadeddata","resize","playing"],$i=["addtrack","removetrack","change"];function Dn(i){return typeof i=="object"&&i!==null&&typeof i.length=="number"}function Sr(i){let e=null,t=!1,n=!1,r=!1,s=null,a=[],c=null,l=!1,d=()=>t?"video":n?"audio":"unknown",y=()=>{let x=d();x!==c&&(c=x,i.setState("mediaType",x))},C=()=>{let x=s;if(!x)return;if(r&&x.videoWidth>0){t=!0;return}if(x.readyState<1)return;let V=x.videoTracks,U=x.audioTracks;if(Dn(V)){if(V.length>0){t=!0;return}Dn(U)&&U.length>0&&(n=!0)}},E=()=>{l||(C(),y())},L=()=>{for(let x of a)x();a=[],s=null};return{beginSource(x){l||e!==x&&(e=x,t=!1,n=!1,r=!1,c=null,y())},attach(x){if(!l){L(),s=x,r=!1;for(let V of Ki){let U=()=>{r=!0,E()};x.addEventListener(V,U),a.push(()=>x.removeEventListener(V,U))}for(let V of[s.videoTracks,s.audioTracks])if(!(!Dn(V)||typeof V.addEventListener!="function"))for(let U of $i){let oe=()=>E();V.addEventListener(U,oe),a.push(()=>V.removeEventListener?.(U,oe))}E()}},noteManifestParsed(x){if(l||!x)return;let V=typeof x.video=="boolean"?x.video:null,U=typeof x.audio=="boolean"?x.audio:null;V===!0?t=!0:V===!1&&U===!0&&(n=!0),y()},evaluate:E,current(){return d()},destroy(){l||(l=!0,L())}}}var In="Invalid playlist document",qi=["level","audioTrack","subtitleTrack"];function Wi(i,e){if(typeof i!="string"||i.length===0)return!1;let t=i.trimStart();return t.startsWith("#EXTM3U")?e&&qi.includes(e)?/^#EXT(?:INF|-X-TARGETDURATION):/m.test(t):!0:!1}function kr(i){let e=i.DefaultConfig.loader;return class extends e{load(n,r,s){let a={...s,onSuccess:(c,l,d,y)=>{if(!Wi(c?.data,d?.type)){s.onError({code:0,text:In},d,y,l);return}s.onSuccess(c,l,d,y)}};super.load(n,r,a)}}}var Lr=typeof __PKG_VERSION__<"u"?__PKG_VERSION__:"0.0.0-dev";function Gi(i){let e=`'${i.canPlayType["application/vnd.apple.mpegurl"]}'/'${i.canPlayType["application/x-mpegURL"]}'`,t=i.hlsJsLoaded?`isSupported ${String(i.hlsJsSupported)}`:"not loaded";return[`native: ${e}`,`MediaSource: ${i.MediaSource}`,`ManagedMediaSource: ${i.ManagedMediaSource}`,`WebKitMediaSource: ${i.WebKitMediaSource}`,`hls.js: ${t}`].join(", ")}var Qi={debug:!1,autoStartLoad:!0,startPosition:-1,lowLatencyMode:!1,maxBufferLength:30,maxMaxBufferLength:600,backBufferLength:30,enableWorker:!0,capLevelToPlayerSize:!0,maxNetworkRetries:3,maxMediaRetries:2,retryDelayMs:1e3,retryBackoffFactor:2,loadTimeoutMs:3e4,autoReconnect:!0,reconnectBaseDelayMs:2e3,reconnectMaxDelayMs:3e4,reconnectWindowMs:3e5,stallTimeoutMs:12e4,validatePlaylists:!0},ji=1.1,Yi=["manifestLoadError","manifestLoadTimeOut","manifestParsingError"],Tr=1e4,Xi=1e3,Ji=4e3,Ve="Video took too long to load (network timeout)";function Nn(i){return{type:"network",details:Ve,fatal:!0,timedOut:!0,attempts:i}}function xr(i,e){let t=i?.code,r={type:(e==="initial"?t!==MediaError.MEDIA_ERR_DECODE:t===MediaError.MEDIA_ERR_NETWORK)?"network":"media",details:i?.message||(e==="initial"?"Failed to load HLS source":"Native HLS playback error"),fatal:!0};return typeof t=="number"&&t>0&&(r.mediaErrorCode=t),i?.message&&(r.mediaErrorMessage=i.message),r}function Pr(i,e,t){let n={...Qi,...t},r=null,s=null,a=null,c=!1,l=null,d=null,y=null,C=!0,E={corePlayRequested:!1,corePauseRequested:!1},L=null,x=null,V=null,U=null,oe=null,k=0,z=null,J=null,K=0,$=0,g=null,B=0,W=0,H=10,se=5e3,le=!1,P=null,_=0,D=0,G=0,re=null,ve=null,pe=!1,ye=!1,be=!1,ke=null,he=0,Te=null,De=0,xe=0,Ze=0,et=0,gt=15e3,Re=0,Ie=!1,Ne=!1,Pe=!1,Oe=!1,qe=null,Gt=0,He=0,tt=!1,nt=0,rt=0,Ue=null,ce="none",We=null,ge=null,ze=!1,Ee=()=>{let o=s&&!c?Je({kind:"hls",hls:s,details:x,lowLatencyRequested:n.lowLatencyMode===!0}):a?Je({kind:"media",media:a,targetLatency:U??void 0,lowLatency:V?.lowLatency}):null;return o&&(V=o,s&&!c&&(U=o.targetLatency)),o},Qt=()=>a?.seekable?.length?a.seekable.end(a.seekable.length-1):void 0,Fe=(o,u)=>{if(s&&!c&&typeof s.liveSyncPosition=="number")return s.liveSyncPosition;let p=Qt()??o?.seekableRange?.end;return p!==void 0?Math.max(0,p-u):void 0},Me=o=>{if(!a)return o;if(r?.getState("live")){let u=Ee(),p=(s&&!c?s.targetLatency:void 0)||u?.targetLatency||3,m=u?.seekableRange?.start??0,b=Fe(u,p);if(b!==void 0)return Math.max(m,Math.min(o,Math.max(m,b)));let v=a.duration,S=Number.isFinite(v)&&v>0?v:o;return Math.max(m,Math.min(o,S))}return Math.max(0,Math.min(o,a.duration||0))},jt=(o,u)=>{let p=Fe(u,u.targetLatency??3);if(p===void 0||!o.seekable?.length)return;let m=o.seekable.start(o.seekable.length-1);return Math.max(m,Me(p))},Yt=()=>{if(!a||!c||!r?.getState("live"))return!1;let o=Ee();if(!o)return!1;let u=jt(a,o);return u===void 0||u-a.currentTime<=1?!1:(r.logger.info("Native live stall: nudging to the live edge",{from:Math.round(a.currentTime),to:Math.round(u)}),Pe=!0,he=u,a.currentTime=u,!0)},ft=()=>{if(!a||!c||!r?.getState("live"))return;let o=a,u=["canplay","progress","durationchange"],p=()=>{for(let v of u)o.removeEventListener(v,m);o.removeEventListener("seeking",p)},m=()=>{if(o.seeking||r?.getState("seeking")){p();return}let v=Ee();if(!v||(p(),v.atEdge))return;let S=jt(o,v);S!==void 0&&(o.currentTime=S)};for(let v of u)o.addEventListener(v,m);o.addEventListener("seeking",p);let b=y;y=()=>{p(),b?.()},m()},mt=()=>{a&&(a.poster=r?.getState("poster")||"")},it=()=>{if(a)return a;let o=r?.container.querySelector("video");return o?(a=o,a):(a=document.createElement("video"),a.style.cssText="position:absolute;top:0;left:0;width:100%;height:100%;display:block;object-fit:contain;background:#000",a.preload="metadata",a.controls=!1,a.playsInline=!0,mt(),r?.container.appendChild(a),a)},h=o=>{J?.(o??new Error("HLS load cancelled")),J=null,d?.(),d=null,y?.(),y=null,g&&(clearTimeout(g),g=null),yn(),Zn(),We?.(),s&&(s.destroy(),s=null)},f=o=>{h(o),l=null,c=!1,C=!0,K=0,$=0,B=0,W=0,ze=!1,ce="none",Ie=!1,x=null,V=null,U=null,oe=null,r&&xt(r)},F=()=>{if(!a||!r)return;let o=r.getState("muted"),u=r.getState("volume");o!==void 0&&(a.muted=o),u!==void 0&&(a.volume=u)},I=(o,u,p,m)=>{o.done||o.session!==u||(u===k?p?o.reject(m):o.resolve(u):p&&!o.takenOver?o.reject(m):o.resolve(null))},T=(o,u,p)=>{p.then(()=>I(o,u,!1,void 0),m=>I(o,u,!0,m))},N=(o,u)=>new Promise((m,b)=>{let v={session:o,takenOver:!1,done:!1,resolve:S=>{v.done=!0,z===v&&(z=null),m(S)},reject:S=>{v.done=!0,z===v&&(z=null),b(S)}};z=v,T(v,o,u)}),fe=o=>{let u=z;z=null,!(!u||u.done)&&(u.takenOver?u.resolve(null):u.reject(o))},Le=(o,u)=>{let p=z;!p||p.done||(p.session=o,p.takenOver=!0,T(p,o,u))},st=()=>{let o=Jr();if(n.validatePlaylists!==!1){let u=i.getHlsConstructor();u&&u.DefaultConfig?.loader&&(o.pLoader=kr(u))}return o},Xr=()=>{let o={},u=(ee,Q)=>{Q!==void 0&&(o[ee]=Q)},p=n.liveSyncDuration,m=n.liveSyncDurationCount,b=n.liveMaxLatencyDuration,v=n.liveMaxLatencyDurationCount,S=(p!==void 0||b!==void 0)&&(m!==void 0||v!==void 0),A=S&&p!==void 0,O=S&&!A;return S&&r?.logger.warn(`Ignoring ${A?"liveSyncDurationCount/liveMaxLatencyDurationCount":"liveSyncDuration/liveMaxLatencyDuration"}: hls.js rejects a config mixing seconds-based and count-based live latency options`),u("liveSyncDuration",O?void 0:p),u("liveSyncDurationCount",A?void 0:m),u("liveMaxLatencyDuration",O?void 0:b),u("liveMaxLatencyDurationCount",A?void 0:v),u("liveDurationInfinity",n.liveDurationInfinity),u("maxLiveSyncPlaybackRate",n.maxLiveSyncPlaybackRate??(n.lowLatencyMode===!0?ji:void 0)),o},Jr=()=>({debug:n.debug,autoStartLoad:n.autoStartLoad,startPosition:n.startPosition,startLevel:-1,abrEwmaDefaultEstimate:vr(n.initialBandwidthEstimate),lowLatencyMode:n.lowLatencyMode,maxBufferLength:n.maxBufferLength,maxMaxBufferLength:n.maxMaxBufferLength,backBufferLength:n.backBufferLength,enableWorker:n.enableWorker,capLevelToPlayerSize:n.capLevelToPlayerSize,fragLoadingMaxRetry:1,manifestLoadingMaxRetry:1,levelLoadingMaxRetry:1,fragLoadingRetryDelay:500,manifestLoadingRetryDelay:500,levelLoadingRetryDelay:500,...Xr()}),Xt=o=>{let u=n.retryDelayMs??1e3,p=n.retryBackoffFactor??2;return u*Math.pow(p,o)*(.7+Math.random()*.3)},Zr=["bufferAppendError","bufferAppendingError","bufferAddCodecError"],qn=o=>{if(o.response?.text===In)return"PLAYLIST_INVALID";if(o.details==="bufferFullError")return"MEDIA_BUFFER_FULL";if(Zr.includes(o.details))return"MEDIA_APPEND_ERROR";switch(o.type){case"network":return"MEDIA_NETWORK_ERROR";case"media":case"mux":return"MEDIA_DECODE_ERROR";default:return"PLAYBACK_FAILED"}},ei=(o,u)=>{let p=o.attempts??(o.type==="network"?K:o.type==="media"||o.type==="mux"?$:0),m={type:o.type,retriesExhausted:u,attempts:p};o.mediaErrorCode!==void 0&&(m.mediaErrorCode=o.mediaErrorCode),o.mediaErrorMessage!==void 0&&(m.mediaErrorMessage=o.mediaErrorMessage),o.timedOut&&(m.timedOut=!0),typeof o.response?.code=="number"&&o.response.code>0&&(m.httpStatus=o.response.code);let b=Z(o.url);return b&&(m.url=b),m},Be=(o,u,p)=>{let m=k,b=p??(u?`HLS error: ${o.details} (max retries exceeded)`:`HLS error: ${o.details}`);r?.logger.error(b,{type:o.type,details:o.details}),r?.setState("playbackState","error"),r?.setState("buffering",!1);let v=ei(o,u);bn(o)&&!pe&&(v.reconnecting=!0),r?.emit("error",{code:qn(o),message:b,fatal:!0,timestamp:Date.now(),detail:v}),m===k&&En(o)},Jt=()=>{g&&(clearTimeout(g),g=null)},ti=o=>{if(!i.getHlsConstructor()||!s)return!1;if(o.fatal){let p=Date.now();if(p-W>se?(B=1,W=p):B++,B>=H)return r?.logger.error(`Too many fatal errors (${B} in ${se}ms), giving up`),Jt(),Be(o,!0),h(new Error(o.details)),!0;switch(r?.logger.error("Fatal HLS error",{type:o.type,details:o.details}),o.type){case"network":{let m=n.maxNetworkRetries??3;if(K>=m)return r?.logger.error(`Network error recovery failed after ${K} attempts`),Jt(),Be(o,!0),!0;K++;let b=Xt(K-1);r?.logger.info(`Attempting network error recovery (attempt ${K}/${m}) in ${b}ms`),r?.emit("error:network",{error:new Error(o.details)}),g&&clearTimeout(g);let v=Yi.includes(o.details),S=k;g=setTimeout(()=>{S!==k||!s||(v&&l?s.loadSource(l):s.startLoad())},b);break}case"media":case"mux":{let m=n.maxMediaRetries??2;if($>=m)return r?.logger.error(`Media error recovery failed after ${$} attempts`),Jt(),Be(o,!0),!0;$++;let b=Xt($-1);r?.logger.info(`Attempting media error recovery (attempt ${$}/${m}) in ${b}ms`),r?.emit("error:media",{error:new Error(o.details)}),g&&clearTimeout(g);let v=k;g=setTimeout(()=>{v!==k||!s||s.recoverMediaError()},b);break}default:return Jt(),Be(o,!1),!0}}return!1},Wn=(o,u)=>{let p=o.type==="network",m=p?n.maxNetworkRetries??3:n.maxMediaRetries??2,b=p?K:$;if(!l||b>=m){Be(o,b>=m);return}let v=u??a?.currentTime??0;p?K++:$++;let S=b+1,A=Xt(S-1);r?.logger.info(`Attempting native ${o.type} error recovery (attempt ${S}/${m}) in ${A}ms`),r?.emit(p?"error:network":"error:media",{error:new Error(o.details)}),g&&clearTimeout(g);let O=k;g=setTimeout(()=>{O===k&&ni(o,v)},A)},ni=async(o,u)=>{if(!l)return;let p=++k,m=l,b=r?.getState("live")??!1;try{if(h(new Error("HLS load cancelled: native error recovery")),r?.setState("playbackState","loading"),await vt(m,!1,{phase:"recovery",attempt:K+$}),p!==k)return;b?ft():a&&u>0&&(a.currentTime=u),r?.setState("playbackState","ready"),r?.setState("buffering",!1);try{await a?.play()}catch(v){r?.logger.info("Native error recovery: resume refused; waiting for the viewer",{reason:v?.name})}}catch{if(p!==k)return;r?.logger.warn("Native error recovery attempt failed"),Wn(o,u)}},vt=async(o,u=!1,p)=>mn(o,u,fn(o,p)),fn=(o,u)=>{let p=it();c=!0;let m={videoEl:p,reloadInFlight:u!==void 0};return r&&(y=Hn(p,r,Ee,E,{native:!0,reload:()=>{if(!u||!m.reloadInFlight)return null;let b=!ze;return ze=!0,{phase:u.phase,attempt:u.attempt,report:b}}})),L?.beginSource(o),L?.attach(p),m},mn=(o,u,p,m=!1)=>{let b=k,{videoEl:v}=p;return ce="loading",new Promise((S,A)=>{let O=!1,ee=null,Q=!1,ue=null,R=()=>{Q=!0,p.reloadInFlight=!1,J===ae&&(J=null),v.removeEventListener("loadedmetadata",q),v.removeEventListener("error",j),ee!==null&&(clearTimeout(ee),ee=null)},ae=te=>{Q||(R(),A(te))};J=ae;let q=()=>{if(Q)return;if(b!==k){R(),A(new Error("HLS load cancelled"));return}R(),ce="loaded",le=!0,ze=!1,u&&(K=0,$=0);let te=()=>{Wn(xr(v.error,"playback"))};v.addEventListener("error",te);let Ce=()=>{(K>0||$>0)&&(r?.logger.debug("Native playback recovered, resetting retry budgets"),K=0,$=0)};v.addEventListener("playing",Ce);let we=()=>{v.removeEventListener("error",te),v.removeEventListener("playing",Ce)},Se=y;y=()=>{we(),Se?.()},r?.setState("source",{src:o,type:"application/x-mpegURL"}),r?.emit("media:loaded",{src:o,type:"application/x-mpegURL"}),O&&m&&r?.getState("paused")!==!0&&v.play().catch(()=>{}),S()},j=()=>{if(Q)return;if(!u||b!==k){R(),A(new Error(v.error?.message||"Failed to load HLS source"));return}let te=xr(v.error,"initial");ue=te;let Ce=te.type==="network",we=Ce?n.maxNetworkRetries??3:n.maxMediaRetries??2,Se=Ce?K:$;if(Se>=we){R(),r?.logger.error(`Native HLS load failed after ${Se} ${te.type} retries`,{src:Z(o)}),Be(te,!0),A(new Error(te.details));return}Ce?K++:$++;let nn=Xt(Se);r?.logger.info(`Retrying native HLS load after ${te.type} error (attempt ${Se+1}/${we}) in ${nn}ms`),r?.emit(Ce?"error:network":"error:media",{error:new Error(te.details)}),g&&clearTimeout(g),g=setTimeout(()=>{g=null,!(Q||b!==k)&&(O=!0,v.src=o,v.load())},nn)},de=n.loadTimeoutMs??3e4;de>0&&(ee=setTimeout(()=>{if(Q||b!==k)return;if(R(),!u){A(new Error(Ve));return}r?.logger.error(`Native HLS load timed out after ${de}ms`,{src:Z(o)});let te=Nn(K+$);h(),v.removeAttribute("src"),v.load(),ue?.mediaErrorCode!==void 0&&(te.mediaErrorCode=ue.mediaErrorCode),ue?.mediaErrorMessage!==void 0&&(te.mediaErrorMessage=ue.mediaErrorMessage),Be(te,!1,Ve),A(new Error(Ve))},de)),v.addEventListener("loadedmetadata",q),v.addEventListener("error",j),v.src=o,v.load()})},vn=async o=>{let u=k;if(await i.loadHlsJs(),u!==k)throw new Error("HLS load cancelled");let p=it();return c=!1,s=i.createHlsInstance(st()),r&&(y=Hn(p,r,Ee,E)),L?.beginSource(o),L?.attach(p),new Promise((m,b)=>{if(!s||!r){b(new Error("HLS not initialized"));return}let v=!1,S=null,A=()=>{S!==null&&(clearTimeout(S),S=null)},O=q=>{v||(v=!0,A(),b(q))};J=O;let ee=()=>{J===O&&(J=null)};d=wr(s,r,{onManifestParsed:(q,j)=>{u===k&&(L?.noteManifestParsed(j),v||(v=!0,ee(),A(),le=!0,r?.setState("source",{src:o,type:"application/x-mpegURL"}),r?.emit("media:loaded",{src:o,type:"application/x-mpegURL"}),m()))},onLevelSwitched:()=>{},onLevelDetails:q=>{u===k&&(x=q,Ee())},onPlaylistDetails:q=>{if(u!==k)return;let j=q.fragmentStart??q.fragments?.[0]?.start??0;oe=Number.isFinite(j)?j:null},isLowLatencyRequested:()=>n.lowLatencyMode===!0,onError:q=>{if(u!==k)return;ti(q)&&!v&&(v=!0,ee(),A(),b(new Error(q.details)))},onFragLoaded:()=>{u===k&&K>0&&(r?.logger.debug("Fragment loaded, resetting network retry budget"),K=0)},onFragBuffered:()=>{u===k&&$>0&&(r?.logger.debug("Fragment buffered, resetting media retry budget"),$=0)},getIsAutoQuality:()=>C});let Q=s,ue=(q,j)=>{if(u!==k||s!==Q||!r||j?.fatal!==!1||j.details!=="fragLoadError"&&j.details!=="fragLoadTimeOut")return;let de=j.frag?.type,te=j.frag?.stats?.loading?.start,Ce=j.frag?.stats?.loading?.end,we=j.frag?.stats?.loaded;if(de!=="main"&&de!=="audio"&&de!=="subtitle"||typeof te!="number"||!Number.isFinite(te)||Ce!==0||typeof we!="number"||!Number.isFinite(we)||we<0)return;let Se=performance.now()-te;!Number.isFinite(Se)||Se<0||r.emit("media:segment",{kind:de,durationMs:Se,bytes:we,ok:!1})};Q.on("hlsError",ue);let R=d;d=()=>{Q.off("hlsError",ue),R?.()};let ae=n.loadTimeoutMs??3e4;ae>0&&(S=setTimeout(()=>{v||u!==k||(v=!0,ee(),r?.logger.error(`HLS load timed out after ${ae}ms`,{src:Z(o)}),Be(Nn(K),!1,Ve),u===k&&h(),b(new Error(Ve)))},ae)),s.attachMedia(p),s.loadSource(o)})},at=(o=!1)=>{o||lt(),P&&(clearTimeout(P),P=null),_=0,D=0,G=0,ve=null,pe=!1,ye=!1,ze=!1},Gn=()=>!(typeof document<"u"&&document.hidden||typeof navigator<"u"&&navigator.onLine===!1),Qn=o=>{let u=o??r?.getState("paused")===!0,p=Date.now();u&&He===0?He=p:!u&&He!==0&&(Gt+=p-He,He=0)},ot=()=>(Qn(),Gt+(He!==0?Date.now()-He:0)),jn=()=>{let o=n.stallTimeoutMs??0;if(o<=0||De!==0)return;De=Date.now(),nt=ot(),rt=a?.currentTime??0,Te=setTimeout(Zt,o),Ue?.();let u=a;if(u){let p=()=>{rt=u.currentTime};u.addEventListener("seeked",p),u.addEventListener("loadedmetadata",p),Ue=()=>{u.removeEventListener("seeked",p),u.removeEventListener("loadedmetadata",p)}}},lt=()=>{Ue?.(),Ue=null,Te&&(clearTimeout(Te),Te=null),De=0},Zt=()=>{if(Te=null,!r||De===0)return;let o=n.stallTimeoutMs??0;if(r.getState("paused")){let p=Date.now()-De-(ot()-nt),m=Math.max(1e3,o-p);Te=setTimeout(Zt,m);return}if(!Gn()){lt();return}if(a&&!r.getState("seeking")&&a.currentTime-rt>.5){r.logger.info("Stall ceiling found playback advancing; the stall is over"),lt(),Ie&&!ye&&!P&&en();return}let u=Date.now()-De-(ot()-nt);if(u<o){Te=setTimeout(Zt,o-u);return}if(u-o>Math.max(2*gt,Tr)){r.logger.info("Stall ceiling ran late; page was suspended, restarting the clock",{elapsedMs:Math.round(u)}),De=Date.now(),nt=ot(),rt=a?.currentTime??0,Te=setTimeout(Zt,o);return}r.logger.warn(`Playback stalled for ${Math.round(u/1e3)}s, giving up`),yn(),P&&(clearTimeout(P),P=null),k++,h(new Error("HLS load cancelled: playback stalled")),ye=!1,lt(),Yn(u,n.stallTimeoutMs??0,!0)},en=()=>{if(!a||ke)return;qe?.(),qe=null,he=a.currentTime,Re=0,Ne=!1,Pe=!1,Oe=!1,xe=0;let o=c&&r?.getState("live")===!0,u=s?.targetDuration??s?.levels?.[s?.currentLevel]?.details?.targetduration??0,p=Math.max(15,4*(u||0)||15),m=o?Xi:Math.min(p*1e3,3e4);gt=m,Ze=Date.now(),et=ot();let b=a,v=()=>{he=b.currentTime,Oe=!0};b.addEventListener("seeked",v),qe=()=>b.removeEventListener("seeked",v);let S=()=>{ke=setTimeout(O,m)},A=(ee=!1)=>{Re=0,Ne=!1,Pe=!1,he=a?.currentTime??0,ee||(xe=0)},O=()=>{if(!a||!r)return;let ee=Date.now(),Q=ee-Ze,ue=Q>Math.max(2*m,Tr);Ze=ee;let R=ot(),ae=R-et;if(et=R,ue){r.logger.info("Stall check ran late; page was suspended, not stalled",{sinceLastCheckMs:Math.round(Q)}),A(),Oe=!1,S();return}if(r.getState("paused")){he=a.currentTime,Oe=!1,xe=0,S();return}let q=r.getState("seeking"),j=Ie&&!r.getState("ended")&&Gn(),de=!1;if(j&&q?(xe===0&&(xe=Date.now()),de=Date.now()-xe>=p*1e3):xe=0,!j||q&&!Pe&&!de){A(!0),Oe=!1,S();return}Oe&&(Oe=!1,Pe||(Re=0,Ne=!1)),Pe&&!q&&(Pe=!1);let Ce=a.currentTime-he;if(!de&&Ce>.5){Re=0,Ne=!1,Pe=!1,he=a.currentTime,lt(),S();return}Re+=Math.max(0,Q-ae);let we=de?Date.now()-xe:Re,Se=p*1e3,nn=o?we>=Se:we>Se;if(de||nn){r.logger.warn("Playback stall detected \u2014 no timeupdate progress",{elapsed:Math.round(we),currentTime:a.currentTime,targetDuration:Math.round(p)}),jn(),xe=0,Re=0,Ne=!1,Pe=!1;let ri={type:"network",details:"Playback stalled \u2014 no data received",fatal:!0};yn(),En(ri);return}let rr=n.liveStallNudgeMs??Ji;o&&rr>0&&!Ne&&Re>=rr&&Yt()&&(Ne=!0,jn()),S()};S()},yn=()=>{ke&&(clearTimeout(ke),ke=null),qe?.(),qe=null},Yn=(o,u,p=!1)=>{if(pe)return;pe=!0;let m=_,b=ve;r?.emit("error:reconnect-exhausted",{attempts:m,elapsedMs:o,windowMs:u}),r?.setState("playbackState","error"),r?.setState("buffering",!1),r?.emit("error",{code:p?"MEDIA_NETWORK_ERROR":b?qn(b):"PLAYBACK_FAILED",message:p?`Playback stalled for ${Math.round(o/1e3)}s and did not recover`:`HLS auto-reconnect gave up after ${m} attempts over ${Math.round(o/1e3)}s`,fatal:!0,timestamp:Date.now(),detail:{type:b?.type??(p?"network":"other"),retriesExhausted:!0,attempts:m,reconnectExhausted:!0,...p?{stalled:!0}:{}}})},Xn=()=>{if(pe||P)return;let o=k,u=(r?.getState("live")??!1)&&be,p=n.reconnectWindowMs??3e5,m=u?1/0:p,b=Date.now()-D;if(b>m){r?.logger.warn(`Auto-reconnect window exhausted after ${_} attempts`),Yn(b,m);return}if(u&&b>6e5&&(r?.emit("error:reconnecting",{attempt:_+1,delayMs:0,elapsedMs:b,windowMs:m,longOutage:!0}),o!==k))return;let S=n.reconnectBaseDelayMs??2e3,A=n.reconnectMaxDelayMs??3e4,O=Math.min(S*Math.pow(2,_),A),ee=O>=A,Q=u&&ee?3e4:Math.round(O*(.7+Math.random()*.3));r?.logger.info(`Scheduling auto-reconnect attempt ${_+1} in ${Q}ms`),r?.emit("error:reconnecting",{attempt:_+1,delayMs:Q,elapsedMs:b,windowMs:m}),o===k&&(P=setTimeout(()=>{P=null,Jn()},Q))},bn=o=>{if(n.autoReconnect===!1||!l)return!1;let u=(r?.getState("live")??!1)&&be,p=ve?.timedOut===!0;return!u&&!le&&!o.timedOut&&!p?!1:o.type==="network"||o.type==="media"||o.type==="mux"},En=o=>{bn(o)&&(D===0&&(D=Date.now(),G=a?.currentTime??0,ve=o),Xn())},Jn=async()=>{if(!r||!l)return;ye=!0;let o=++k;_++;let u=l,p=r.getState("live"),m=c,b=ce==="deferred"||ce==="released",v=G;r.logger.info(`Auto-reconnect attempt ${_}`,{src:Z(u)});try{if(h(new Error("HLS load cancelled: reconnecting")),K=0,$=0,B=0,W=0,l=u,r.setState("playbackState","loading"),m&&i.supportsNativeHLS()){if(r.getState("paused")&&(b||n.autoStartLoad===!1&&p)){nr(u),r.setState("playbackState","ready"),r.setState("buffering",!1),r.emit("error:recovered",{attempt:_,elapsedMs:Date.now()-D}),r.logger.info("Auto-reconnect: viewer is paused; the next play loads the source"),at();return}await vt(u,!1,{phase:"reconnect",attempt:_})}else await vn(u);if(o!==k)return;p?ft():a&&v>0&&(a.currentTime=v),F(),r.setState("playbackState","ready"),r.setState("buffering",!1),r.emit("error:recovered",{attempt:_,elapsedMs:Date.now()-D}),r.logger.info("Auto-reconnect succeeded"),at(!0);let S=r.getState("paused");if(S||en(),S)r.logger.info("Stream reconnected while paused; maintaining pause at live edge"),tn(!0);else try{await a?.play()}catch(A){r.logger.info("Auto-reconnect: resume refused; waiting for the viewer",{reason:A?.name})}}catch{if(o!==k)return;r?.logger.warn(`Auto-reconnect attempt ${_} failed`),Xn()}finally{ye=!1}},Zn=()=>{ge&&(clearTimeout(ge),ge=null)},er=o=>{We?.();let u=a;if(!u)return;let p=k,m=Object.prototype.hasOwnProperty.call(u,"play"),b=u.play,v=()=>{We===v&&(We=null),u.play===S&&(m?u.play=b:delete u.play)},S=function(...A){return v(),p===k&&r&&o(),b.apply(u,A)};u.play=S,We=v},tr=(o,u,p)=>{if(!r||o!==l)return;let m=k,b=p??fn(o,u?{phase:"resume",attempt:1}:void 0);if(!u){mn(o,!0,b,!0).catch(()=>{});return}r.setState("playbackState","loading"),r.setState("buffering",!0),mn(o,!1,b).then(()=>{m!==k||!r||(F(),ft(),r.setState("playbackState","ready"),r.setState("buffering",!1),r.getState("paused")&&tn(!0))},v=>{if(m!==k||!r)return;let S=v instanceof Error?v.message:"Failed to load HLS source",A=S===Ve?Nn(0):{type:"network",details:S,fatal:!0};if(!bn(A)){r.logger.warn("Native live resume failed and auto-reconnect is off",{message:S}),h(),a?.removeAttribute("src"),a?.load(),Be(A,!1,S===Ve?Ve:void 0);return}r.logger.warn("Native live resume failed; handing off to auto-reconnect",{message:S}),En(A)})},nr=o=>{let u=a;if(!u||!r)return;h(new Error("HLS load cancelled: native source released")),u.removeAttribute("src"),u.load(),lt(),Ie=!1;let p=le;ce=p?"released":"deferred",er(()=>tr(o,p))},wn=o=>{let u=it();u.preload="none",u.getAttribute("src")!==null&&(u.removeAttribute("src"),u.load());let p=fn(o);return ce="deferred",er(()=>tr(o,!1,p)),Promise.resolve()},tn=o=>{Zn();let u=n.nativePauseReleaseMs??0;if(!o||u<=0||!c||ce!=="loaded"||!r?.getState("live"))return;let p=k;ge=setTimeout(()=>{ge=null,!(p!==k||!c||ce!=="loaded")&&(!r?.getState("paused")||!r.getState("live")||!l||(r.logger.info("Native live source paused; releasing it",{afterMs:u}),nr(l)))},u)};return{id:"hls-provider",name:e.name,version:Lr,type:"provider",description:e.description,canPlay(o){let u=o.toLowerCase();return!!(u.split("?")[0].split("#")[0].endsWith(".m3u8")||u.includes("application/x-mpegurl")||u.includes("application/vnd.apple.mpegurl"))},async init(o){r=o,r.logger.info(`HLS plugin${e.logSuffix} initialized`),L=Sr(r);let u=r.on("playback:play",async()=>{if(a&&a.paused)try{E.corePlayRequested=!0,await a.play()}catch(R){E.corePlayRequested=!1,R?.name==="NotAllowedError"?(r?.logger.info("Play blocked by the autoplay policy; waiting for the viewer"),r?.emit("playback:blocked",{reason:"autoplay",name:"NotAllowedError"})):r?.logger.warn("Play failed",R)}}),p=r.on("playback:pause",()=>{if(a){if(a.paused){E.corePlayRequested&&(E.corePlayRequested=!1,a.pause());return}E.corePauseRequested=!0,E.corePlayRequested=!1,a.pause()}}),m=r.on("playback:seeking",({time:R})=>{a&&Number.isFinite(R)&&(a.currentTime=Me(R))}),b=r.on("volume:change",({volume:R})=>{a&&(a.volume=R)}),v=r.on("volume:mute",({muted:R})=>{a&&(a.muted=R)}),S=r.on("playback:ratechange",({rate:R})=>{a&&(a.playbackRate=R)}),A=r.on("quality:select",({quality:R,auto:ae})=>{if(!s||c){r?.logger.warn("Quality selection not available");return}if(ae||R==="auto")C=!0,s.currentLevel=-1,r?.logger.debug("Quality: auto selection enabled"),r?.setState("currentQuality",{id:"auto",label:"Auto",width:0,height:0,bitrate:0,active:!0});else{C=!1;let q=parseInt(R.replace("level-",""),10);if(!isNaN(q)&&q>=0&&q<s.levels.length){s.nextLevel=q,r?.logger.debug(`Quality: queued switch to level ${q}`);let j=s.levels[q];if(j){let de=Xe(j);r?.setState("currentQuality",{id:`level-${q}`,label:`${de}...`,width:j.width,height:j.height,bitrate:j.bitrate,active:!1})}}}}),O=r.on("track:audio",({trackId:R})=>{if(!s||c){r?.logger.warn("Audio track selection not available");return}let ae=Er(R),q=s.audioTracks??[];if(ae<0||ae>=q.length){r?.logger.warn("Ignoring unknown audio track selection",{trackId:R});return}s.audioTrack=ae,r?.logger.debug(`Audio: queued switch to track ${ae}`)});typeof window<"u"&&(re=()=>{(P!==null||D>0||ye||_>0&&!pe)&&(P&&(r?.logger.info("Browser back online, reconnecting immediately"),clearTimeout(P),P=null),Jn())},window.addEventListener("online",re));let ee=r.subscribeToState(R=>{R.key==="poster"&&mt()}),Q=r.subscribeToState(R=>{R.key==="live"&&(be=!0)});r.onDestroy(()=>{u(),p(),m(),b(),v(),S(),A(),O(),ee(),Q()});let ue=r.subscribeToState(R=>{R.key==="playing"&&R.value&&(Ie=!0,tt=!0,en()),R.key==="waiting"&&!R.value&&Ie&&!ye&&!P&&en(),R.key==="paused"&&(Qn(!!R.value),R.value||(tt=!0),tn(!!R.value))});r.onDestroy(ue)},async destroy(){r?.logger.info(`HLS plugin${e.logSuffix} destroying`),k++,at(),re&&typeof window<"u"&&(window.removeEventListener("online",re),re=null);let o=new Error("HLS load cancelled: player destroyed");fe(o),f(o),L?.destroy(),L=null,a?.parentNode&&a.parentNode.removeChild(a),a=null,r=null},async loadSource(o){if(!r)throw new Error("Plugin not initialized");r.logger.info(`Loading HLS source${e.logSuffix}`,{src:Z(o)});let u=++k;at(),le=!1,tt=!1,be=!1,r.setState("live",!1);let p=new Error("HLS load cancelled: superseded by a new load");fe(p),f(p),l=o,E.corePlayRequested=!1,E.corePauseRequested=!1,mt(),r.setState("playbackState","loading"),r.setState("buffering",!0);let m;if(r.getState("airplayActive")&&i.supportsNativeHLS())r.logger.info("Using native HLS (AirPlay active)"),m=n.autoStartLoad===!1?wn(o):vt(o,!0);else if(i.isHlsJsSupported())r.logger.info(`Using ${e.engineLabel} for HLS playback`),m=vn(o);else if(i.supportsNativeHLS())r.logger.info("Using native HLS playback (hls.js not supported)"),m=n.autoStartLoad===!1?wn(o):vt(o,!0);else{let v=i.describeSupport(),S=`HLS playback not supported in this browser (${Gi(v)})`;throw r.setState("playbackState","error"),r.setState("buffering",!1),r.emit("error",{code:"SOURCE_NOT_SUPPORTED",message:S,fatal:!0,timestamp:Date.now(),context:{probes:v}}),new Error(S)}let b=await N(u,m);b===null||b!==k||!r||(F(),r.setState("playbackState","ready"),r.setState("buffering",!1))},getCurrentLevel(){return c||!s?-1:s.currentLevel},setLevel(o){if(c||!s){r?.logger.warn("Quality selection not available in native HLS mode");return}s.currentLevel=o},getLevels(){return c||!s?[]:mr(s.levels,s.currentLevel)},getHlsInstance(){return s},isNativeHLS(){return c},getLiveInfo(){if(!(r?.getState("live")||!1))return null;let u=Ee();if(c){let m=u?.targetLatency??3;return{isLive:!0,latency:u?.latency??0,targetLatency:m,drift:0,liveSyncPosition:Fe(u,m),lowLatency:u?.lowLatency??!1}}if(!s)return null;let p=s.targetLatency||u?.targetLatency||3;return{isLive:!0,latency:s.latency||0,targetLatency:p,drift:s.drift||0,liveSyncPosition:Fe(u,p),lowLatency:u?.lowLatency??!1}},async switchToNative(){if(c){r?.logger.debug("Already using native HLS");return}if(!i.supportsNativeHLS()){r?.logger.warn("Native HLS not supported in this browser");return}if(!l){r?.logger.warn("No source loaded");return}r?.logger.info("Switching to native HLS for AirPlay");let o=r?.getState("playing")||!1,u=a?.currentTime||0,p=l,m=U,b=z!==null,v=++k;at(),f(new Error("HLS load cancelled: switching to native HLS")),l=p,U=m;let S=n.autoStartLoad===!1&&!o&&!tt&&r?.getState("paused")!==!1,A=S?wn(p):vt(p,b,b?void 0:{phase:"switch",attempt:1});if(Le(v,A),await A,v===k){if(!S&&a&&u>0&&(a.currentTime=u),!S&&r?.getState("paused")&&tn(!0),o&&a)try{await a.play()}catch(O){r?.logger.info("Could not auto-resume after switch",{reason:O?.name})}r?.logger.info("Switched to native HLS")}},async switchToHlsJs(){if(!c){r?.logger.debug("Already using hls.js");return}if(!i.isHlsJsSupported()){r?.logger.warn("hls.js not supported in this browser");return}if(!l){r?.logger.warn("No source loaded");return}r?.logger.info("Switching back to hls.js");let o=r?.getState("playing")||!1,u=a?.currentTime||0,p=l,m=U,b=++k;at(),f(new Error("HLS load cancelled: switching to hls.js")),l=p,U=m;let v=vn(p);if(Le(b,v),await v,b===k){if(a&&u>0&&(a.currentTime=u),o&&a)try{await a.play()}catch(S){r?.logger.info("Could not auto-resume after switch",{reason:S?.name})}r?.logger.info("Switched to hls.js")}},getPlaylistStart(){return c?null:oe},getDiagnostics(){let o=c?"native":s?"hls.js":null,u=null,p=null;if(s&&typeof s.currentLevel=="number"&&(u=s.currentLevel,s.levels&&u>=0&&s.levels[u])){let O=s.levels[u];p={},typeof O.bitrate=="number"&&Number.isFinite(O.bitrate)&&(p.bitrate=O.bitrate),typeof O.width=="number"&&Number.isFinite(O.width)&&(p.width=O.width),typeof O.height=="number"&&Number.isFinite(O.height)&&(p.height=O.height)}let m=null;if(s&&typeof s.bandwidthEstimate=="number"&&Number.isFinite(s.bandwidthEstimate))m=Math.round(s.bandwidthEstimate);else if(r){let O=r.getState("bandwidth");typeof O=="number"&&Number.isFinite(O)&&O>0&&(m=Math.round(O))}let b=r?!!r.getState("live"):!1,v=r?!!r.getState("lowLatencyMode"):!1,S=O=>{if(!O)return[];let ee=[],Q=Math.min(O.length,32);for(let ue=0;ue<Q;ue++)try{let R=O.start(ue),ae=O.end(ue);Number.isFinite(R)&&Number.isFinite(ae)&&ee.push({start:R,end:ae})}catch{}return ee},A=a??r?.container?.querySelector("video");return{engine:o,selectedLevel:u,quality:p,bandwidthEstimate:m,live:b,lowLatency:v,retryCount:(K||0)+($||0),networkRetryCount:K||0,mediaRetryCount:$||0,reconnectAttempts:_||0,isReconnecting:!!ye,readyState:A?A.readyState:null,networkState:A?A.networkState:null,buffered:S(A?A.buffered:null),seekable:S(A?A.seekable:null)}}}}function Mr(i){return Pr(_n,{name:"HLS Provider",description:"HLS playback provider using hls.js",logSuffix:"",engineLabel:"hls.js"},i)}var Cr=typeof __PKG_VERSION__<"u"?__PKG_VERSION__:"0.0.0-dev";var Zi=["mp4","webm","mov","mkv","ogv","m4v"],_r=["mp3","wav","ogg","flac","aac","m4a","opus","weba"],es=[...Zi,..._r],un={ABORTED:1,NETWORK:2,DECODE:3,SRC_NOT_SUPPORTED:4},ts={mp4:"video/mp4",m4v:"video/mp4",webm:"video/webm",mov:"video/quicktime",mkv:"video/x-matroska",ogv:"video/ogg",mp3:"audio/mpeg",wav:"audio/wav",ogg:"audio/ogg",flac:"audio/flac",aac:"audio/aac",m4a:"audio/mp4",opus:"audio/opus",weba:"audio/webm"};function Ar(i){let e=i?.preload??"metadata",t=i?.loadTimeoutMs??3e4,n=null,r=null,s=null,a=null,c=!1,l=!1,d=!1,y=0,C=null,E=!1,L=g=>{try{return new URL(g,window.location.href).pathname.split(".").pop()?.toLowerCase()??""}catch{return(g.split(".").pop()?.toLowerCase()??"").split("?")[0]??""}},x=g=>ts[g]||"video/mp4",V=g=>_r.includes(g),U=g=>{let H=(g.startsWith("audio/")?document.createElement("audio"):document.createElement("video")).canPlayType(g);return H==="probably"||H==="maybe"},oe=()=>{if(r){if(c){r.poster="";return}r.poster=n?.getState("poster")||""}},k=()=>{if(r)return r;let g=n?.container.querySelector("video");return g?(r=g,r):(r=document.createElement("video"),r.style.cssText="position:absolute;top:0;left:0;width:100%;height:100%;display:block;object-fit:contain;background:#000",r.preload=e,r.controls=!1,r.playsInline=!0,oe(),n?.container.appendChild(r),r)},z=g=>{switch(g?.code){case un.ABORTED:return{code:"PLAYBACK_FAILED",message:"Playback aborted"};case un.NETWORK:return{code:"MEDIA_NETWORK_ERROR",message:"Network error"};case un.DECODE:return{code:"MEDIA_DECODE_ERROR",message:"Decode error - format may not be supported"};case un.SRC_NOT_SUPPORTED:return E?{code:"MEDIA_NETWORK_ERROR",message:"Network error"}:{code:"SOURCE_LOAD_FAILED",message:"Format not supported"};default:return{code:"PLAYBACK_FAILED",message:"Unknown video error"}}},J=g=>{let B=[],W=y,H=(P,_)=>{let D=G=>{W===y&&_(G)};g.addEventListener(P,D),B.push([P,D])},se=()=>{g.ended||!n?.getState("ended")||(n?.setState("ended",!1),n?.setState("playbackState",g.paused?"paused":"playing"))};H("play",()=>{n?.setState("paused",!1),se()}),H("playing",()=>{n?.setState("playing",!0),n?.setState("paused",!1),n?.setState("playbackState","playing"),se(),d=!1,l?l=!1:n?.emit("playback:play",void 0)}),H("pause",()=>{l=!1,n?.setState("playing",!1),n?.setState("paused",!0),n?.setState("playbackState","paused"),d?d=!1:n?.emit("playback:pause",void 0)}),H("ended",()=>{n?.setState("playing",!1),n?.setState("ended",!0),n?.setState("playbackState","ended"),n?.emit("playback:ended",void 0)}),H("timeupdate",()=>{n?.setState("currentTime",g.currentTime),n?.emit("playback:timeupdate",{currentTime:g.currentTime})}),H("durationchange",()=>{n?.setState("duration",g.duration||0)}),H("loadedmetadata",()=>{n?.setState("duration",g.duration||0),n?.emit("media:loadedmetadata",{duration:g.duration||0})}),H("canplay",()=>{n?.setState("buffering",!1),n?.emit("media:canplay",void 0)}),H("canplaythrough",()=>{n?.emit("media:canplaythrough",void 0)}),H("waiting",()=>{n?.setState("buffering",!0),n?.emit("media:waiting",void 0)}),H("progress",()=>{if(g.buffered.length>0){let P=g.buffered.end(g.buffered.length-1),_=g.duration||0,D=_>0?P/_:0;n?.setState("bufferedAmount",D),n?.emit("media:progress",{buffered:D})}}),H("seeking",()=>{n?.setState("currentTime",g.currentTime),n?.setState("seeking",!0),se()}),H("seeked",()=>{n?.setState("seeking",!1),n?.emit("playback:seeked",{time:g.currentTime})}),H("volumechange",()=>{n?.setState("volume",g.volume),n?.setState("muted",g.muted),n?.emit("volume:change",{volume:g.volume,muted:g.muted})}),H("ratechange",()=>{n?.setState("playbackRate",g.playbackRate),n?.emit("playback:ratechange",{rate:g.playbackRate})}),H("stalled",()=>{n?.setState("buffering",!0),n?.emit("media:stalled",void 0),n?.logger.warn("Media stalled - network may be slow")}),H("suspend",()=>{n?.emit("media:suspend",void 0)}),H("abort",()=>{n?.emit("media:abort",void 0)}),H("error",()=>{let P=g.error,{code:_,message:D}=z(P);n?.logger.error("Video error",{mediaErrorCode:P?.code,code:_,message:D}),n?.setState("playbackState","error"),n?.setState("buffering",!1);let G={networkState:g.networkState,readyState:g.readyState};typeof P?.code=="number"&&(G.mediaErrorCode=P.code),n?.emit("error",{code:_,message:D,fatal:!0,timestamp:Date.now(),detail:G})}),H("enterpictureinpicture",()=>{n?.setState("pip",!0),n?.logger.debug("PiP: entered (standard)")}),H("leavepictureinpicture",()=>{n?.setState("pip",!1),n?.logger.debug("PiP: exited (standard)"),(!g.paused||n?.getState("playing"))&&g.play().catch(()=>{})});let le=g;if("webkitPresentationMode"in g){let P=le.webkitPresentationMode;H("webkitpresentationmodechanged",()=>{let _=le.webkitPresentationMode,D=P==="picture-in-picture"&&_==="inline";P=_,n?.setState("pip",_==="picture-in-picture"),n?.logger.debug(`PiP: mode changed to ${_} (webkit)`),D&&g.paused&&g.play().catch(()=>{})})}return()=>{B.forEach(([P,_])=>{g.removeEventListener(P,_)})}},K=()=>{s?.(),s=null,l=!1,d=!1,r&&(r.pause(),r.removeAttribute("src"),r.load())};return{id:"native-provider",name:"Native Media Provider",version:Cr,type:"provider",description:"Native HTML5 playback for video (MP4, WebM, MOV) and audio (MP3, WAV, FLAC, AAC)",canPlay(g){let B=L(g);if(!es.includes(B))return!1;let W=x(B);return U(W)},async init(g){n=g,n.logger.info("Native video plugin initialized");let B=n.on("playback:play",async()=>{if(!n?.getState("chromecastActive")&&r&&r.paused)try{l=!0,await r.play()}catch(D){l=!1,n?.logger.error("Play failed",D)}}),W=n.on("playback:pause",()=>{if(!n?.getState("chromecastActive")&&r){if(r.paused){l&&(l=!1,r.pause());return}d=!0,l=!1,r.pause()}}),H=n.on("playback:seeking",({time:D})=>{if(n?.getState("chromecastActive")||!r||!Number.isFinite(D))return;let G=Math.max(0,Math.min(D,r.duration||0));r.currentTime=G}),se=n.on("volume:change",({volume:D,muted:G})=>{r&&(r.volume=D,r.muted=G)}),le=n.on("volume:mute",({muted:D})=>{r&&(r.muted=D)}),P=n.on("playback:ratechange",({rate:D})=>{r&&(r.playbackRate=D)}),_=n.subscribeToState(D=>{D.key==="poster"&&oe()});n.onDestroy(()=>{B(),W(),H(),se(),le(),P(),_()})},async destroy(){n?.logger.info("Native video plugin destroying"),y++;let g=C;C=null,g?.(new Error("Player destroyed during load")),K(),r?.parentNode&&r.parentNode.removeChild(r),r=null,n=null,a=null,c=!1,E=!1},async loadSource(g){if(!n)throw new Error("Plugin not initialized");let B=L(g),W=x(B),H=V(B);c=H,n.logger.info("Loading native media source",{src:Z(g),mimeType:W,isAudio:H});let se=++y,le=C;if(C=null,le?.(new Error("Load superseded by a newer source")),E=!1,K(),n.setState("playbackState","loading"),n.setState("buffering",!0),n.setState("mediaType",H?"audio":"video"),H){let _=n.getState("title");if(!_||_===a)try{let G=new URL(g,window.location.href).pathname.split("/").pop()||"Audio",re=decodeURIComponent(G.replace(/\.[^.]+$/,"").replace(/[-_]/g," "));a=re,n.setState("title",re)}catch{a="Audio",n.setState("title","Audio")}}n.setState("qualities",[]),n.setState("currentQuality",null);let P=k();return P.style.display=H?"none":"block",oe(),s=J(P),new Promise((_,D)=>{let G=null,re=()=>{P.removeEventListener("loadedmetadata",pe),P.removeEventListener("error",ye),G!==null&&(clearTimeout(G),G=null),C===ve&&(C=null)},ve=be=>{re(),D(be)};C=ve;let pe=()=>{if(se!==y)return;re(),E=!0;let be=n?.getState("muted"),ke=n?.getState("volume");be!==void 0&&(P.muted=be),ke!==void 0&&(P.volume=ke),n?.setState("source",{src:g,type:W}),n?.setState("playbackState","ready"),n?.setState("buffering",!1),n?.emit("media:loaded",{src:g,type:W}),_()},ye=()=>{if(se!==y)return;re();let be=P.error;D(new Error(be?.message||"Failed to load video source"))};t>0&&(G=setTimeout(()=>{se===y&&(re(),n?.setState("playbackState","error"),n?.setState("buffering",!1),D(new Error("Video took too long to load (network timeout)")))},t)),P.addEventListener("loadedmetadata",pe),P.addEventListener("error",ye),P.src=g,P.load()})},getDiagnostics(){let g=r??n?.container?.querySelector("video"),B=H=>{if(!H)return[];let se=[],le=Math.min(H.length,32);for(let P=0;P<le;P++)try{let _=H.start(P),D=H.end(P);Number.isFinite(_)&&Number.isFinite(D)&&se.push({start:_,end:D})}catch{}return se},W=null;return g&&g.videoWidth>0&&g.videoHeight>0&&(W={width:g.videoWidth,height:g.videoHeight}),{readyState:g?g.readyState:null,networkState:g?g.networkState:null,dimensions:W,buffered:B(g?g.buffered:null),seekable:B(g?g.seekable:null)}}}}var Rr={"bandwidth-indicator":{rank:0,exit:"hide"},"skip-backward":{rank:1,exit:"overflow"},"skip-forward":{rank:1,exit:"overflow"},pip:{rank:2,exit:"overflow"},"keyboard-help":{rank:3,exit:"overflow"},chromecast:{rank:4,exit:"overflow"},airplay:{rank:4,exit:"overflow"},volume:{rank:5,exit:"overflow"},captions:{rank:6,exit:"overflow"},quality:{rank:6,exit:"hide"},time:{rank:7,exit:"hide"},play:{rank:"never",exit:"overflow"},"live-indicator":{rank:"never",exit:"overflow"},settings:{rank:"never",exit:"overflow"},fullscreen:{rank:"never",exit:"overflow"},spacer:{rank:"never",exit:"overflow"}};function dn(i,e){return i.map(t=>{let n=Rr[t],r=e?.[t]??n?.rank??3;return{id:t,rank:r,exit:n?.exit??"overflow"}})}function On(i,e){if(!i.includes("quality")||i.includes("settings"))return;let[t]=dn(["quality"],e);if(t.rank!=="never")throw new Error(`uiPlugin: a layout with "quality" needs "settings" as well. The quality control hides when the bar does not fit, and the settings menu is where its Quality row lives. Add "settings" to controls, pin quality with priority: { quality: 'never' }, or set responsive: false.`)}function ns(i,e,t,n){let r=i.reduce((c,l)=>c+l,0),s=e*Math.max(0,i.length-1),a=n?t+e:0;return r+s+a}function Fn(i,e,t,n){let r=i.map(d=>d.id);if(e<=0)return{inBar:r,overflow:[],hidden:[]};let a=[...i.filter(d=>d.visible&&d.width>0)],c=new Set,l=new Set;for(;ns(a.map(d=>d.width),t,n,c.size>0)>e;){let d=-1;for(let C=0;C<a.length;C++){let E=a[C];E.rank!=="never"&&(d===-1||E.rank<=a[d].rank)&&(d=C)}if(d===-1)break;let[y]=a.splice(d,1);(y.exit==="hide"?l:c).add(y.id)}return{inBar:r.filter(d=>!c.has(d)&&!l.has(d)),overflow:r.filter(d=>c.has(d)),hidden:r.filter(d=>l.has(d))}}var Bn=`
/* ============================================
   Container & Base
   ============================================ */
.sp-container {
  position: relative;
  /* Own stacking context: the control bar, menus and overlays all carry
     z-index, and without this they compete with the host page's own layers
     instead of staying inside the player. */
  isolation: isolate;
  width: 100%;
  height: 100%;
  background: #000;
  overflow: hidden;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}

.sp-container video {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: contain;
}

/* The container is a tab stop - the plugin sets tabindex="0" on it so the
   keyboard shortcuts have somewhere to land - so it must show where focus is.
   A pointer press focuses it too, which is why the ring is on :focus-visible
   and the plain :focus keeps outline:none: clicking the video should not draw
   a box around the player. The offset is negative so the ring is painted
   inside the player box; drawn outside it, a host page's own overflow or a
   flush-fitting wrapper can clip it away. */
.sp-container:focus {
  outline: none;
}

.sp-container:focus-visible {
  outline: 3px solid var(--sp-accent, #e50914);
  outline-offset: -3px;
}

/* ============================================
   Gradient Overlay
   ============================================ */
.sp-gradient {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 160px;
  background: linear-gradient(
    to top,
    rgba(0, 0, 0, 0.8) 0%,
    rgba(0, 0, 0, 0.4) 50%,
    transparent 100%
  );
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.25s ease;
  z-index: 5;
}

.sp-gradient--visible {
  opacity: 1;
}

/* ============================================
   Controls Container
   ============================================ */
.sp-controls {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  padding: 0 12px 12px;
  /* Composed through a variable so the fullscreen rule below can add the
     device's own inset without restating the 12px. */
  padding-bottom: calc(12px + var(--sp-inset-bottom, 0px));
  gap: 4px;
  /* Declared on the bar because the fit needs the same number the volume rules
     below use: the slider expands mid-interaction and the plugin reserves the
     room in advance (see interactionReserve() in index.ts, which reads this
     property off this element at init). One declaration, so the stylesheet and
     the arithmetic cannot drift. Both the bar and the overflow tray are inside
     .sp-controls, so a volume control inherits it wherever the fit put it. */
  --sp-volume-slider-width: 64px;
  opacity: 0;
  transform: translateY(4px);
  transition: opacity 0.25s ease, transform 0.25s ease;
  z-index: 10;
}

.sp-controls--visible {
  opacity: 1;
  transform: translateY(0);
}

.sp-controls--hidden {
  opacity: 0;
  transform: translateY(4px);
  pointer-events: none;
}

/* ============================================
   Safe Area (fullscreen only)

   Scoped to :fullscreen on purpose. Applied unconditionally, the inset would
   push an inline player's controls up on any page whose viewport meta says
   viewport-fit=cover, where there is no notch or home indicator over the
   player at all. Both the bar and the progress wrapper are direct children of
   the container, which is the element that goes fullscreen.

   The :-webkit-full-screen twin is a separate rule because an unknown
   pseudo-class anywhere in a selector list invalidates the whole rule.

   Nothing is needed in packages/embed/iframe.html: viewport-fit has no effect
   inside an iframe.
   ============================================ */
:fullscreen > .sp-controls,
:fullscreen > .sp-progress-wrapper {
  --sp-inset-bottom: env(safe-area-inset-bottom, 0px);
}

:-webkit-full-screen > .sp-controls,
:-webkit-full-screen > .sp-progress-wrapper {
  --sp-inset-bottom: env(safe-area-inset-bottom, 0px);
}

/* ============================================
   Progress Bar (Above Controls)
   ============================================ */
.sp-progress-wrapper {
  position: absolute;
  bottom: calc(48px + var(--sp-inset-bottom, 0px));
  left: 12px;
  right: 12px;
  height: 20px;
  display: flex;
  align-items: center;
  cursor: pointer;
  z-index: 10;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.25s ease;
}

.sp-progress-wrapper--visible {
  opacity: 1;
  pointer-events: auto;
}

/* Touch: a 20px wrapper is not a 20px target. The control bar is a later
   sibling at the same z-index and spans 0..56px from the bottom, so it wins
   hit-testing in the 48..56 overlap and the exclusive region for scrubbing is
   12px. The wrapper grows UPWARD to 44px (48..92) because growing downward
   would be swallowed by the bar; the 3px bar itself stays exactly where it was
   (centred 8.5px above the wrapper's bottom edge, which is what
   align-items: center gave it inside 20px). The handle and tooltip
   enlargements are gated behind (hover: hover) and never match a finger, but
   .sp-progress--dragging is not, so the handle still appears mid-drag.

   any-pointer, not pointer: (pointer: coarse) describes the PRIMARY pointer
   only, so a hybrid laptop with a mouse and a touchscreen reports fine and kept
   the 12px exclusive region under a finger. (any-pointer: coarse) is true
   whenever a coarse pointer is available at all, which is the population that
   needs the target. The cost on such a machine is 24px of extra hit area for
   the mouse, over the player's own bottom edge. */
@media (any-pointer: coarse) {
  .sp-progress-wrapper {
    height: 44px;
    align-items: flex-end;
    padding-bottom: 8.5px;
    box-sizing: border-box;
  }
}

.sp-progress {
  position: relative;
  width: 100%;
  height: 3px;
  background: rgba(255, 255, 255, 0.3);
  border-radius: 1.5px;
  transition: height 0.15s ease;
}

@media (hover: hover) {
  .sp-progress-wrapper:hover .sp-progress {
    height: 5px;
  }
}

.sp-progress--dragging {
  height: 5px;
}

/* ============================================
   Timeline extension layer (timeline-registry.ts)

   A zero-height line lying exactly on the rail's centre, spanning exactly the
   rail's width, so an extension can position by percentage and land on the
   same pixels the seek slider maps a press to. The 10px offset is the rail
   centre in BOTH wrapper modes: the fine-pointer wrapper is 20px tall with the
   3px rail centred (8.5..11.5 from the bottom), and the coarse-pointer wrapper
   is 44px tall with 8.5px of bottom padding and align-items: flex-end, which
   puts the rail in the same place.

   Inert by default: only the explicit hit targets an extension puts inside it
   take pointer input, so an ordinary press on the rail still seeks.
   ============================================ */
.sp-progress__extension {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 10px;
  height: 0;
  z-index: 3;
  pointer-events: none;
}

/* Editing reserves a lane below the rail for an extension's second handle, by
   lifting the whole wrapper clear of the control bar. The lane above needs no
   reservation - it is over the picture. */
.sp-progress-wrapper--editing {
  bottom: calc(92px + var(--sp-inset-bottom, 0px));
}

.sp-progress__track {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  border-radius: inherit;
  overflow: hidden;
}

.sp-progress__buffered {
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  background: rgba(255, 255, 255, 0.4);
  border-radius: inherit;
  transition: width 0.1s linear;
}

.sp-progress__filled {
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  background: var(--sp-accent, #e50914);
  border-radius: inherit;
}

/* Chapter markers */
.sp-progress__markers {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.sp-progress__marker {
  position: absolute;
  top: 0;
  width: 2px;
  height: 100%;
  margin-left: -1px;
  background: rgba(0, 0, 0, 0.65);
}

.sp-progress__handle {
  position: absolute;
  top: 50%;
  width: 14px;
  height: 14px;
  background: var(--sp-accent, #e50914);
  border-radius: 50%;
  transform: translate(-50%, -50%) scale(0);
  transition: transform 0.15s ease;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.3);
}

@media (hover: hover) {
  .sp-progress-wrapper:hover .sp-progress__handle {
    transform: translate(-50%, -50%) scale(1);
  }
}

.sp-progress--dragging .sp-progress__handle {
  transform: translate(-50%, -50%) scale(1);
}

/* While an extension owns the pointer the bar must not also look like it is
   scrubbing: the tooltip is suppressed inline by the control, and the handle
   stops responding to hover growth.

   This has to come after the :hover and --dragging rules AND match their
   specificity, which is why the hover case is spelled out rather than left to
   the bare class: an extension drag is a pointer drag, so the pointer is over
   the wrapper the whole time and the hover rule is always the competing one. */
.sp-progress-wrapper--ext-dragging .sp-progress__handle,
.sp-progress-wrapper--ext-dragging:hover .sp-progress__handle {
  transform: translate(-50%, -50%);
}

/* Thumbnail Preview */
.sp-thumbnail-preview {
  position: absolute;
  bottom: calc(100% + 8px);
  transform: translateX(-50%);
  pointer-events: none;
  display: none;
  z-index: 21;
  border-radius: 4px;
  overflow: hidden;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
  border: 2px solid rgba(255, 255, 255, 0.2);
}

.sp-thumbnail-preview__img {
  background-repeat: no-repeat;
}

/* Progress Tooltip */
.sp-progress__tooltip {
  position: absolute;
  bottom: calc(100% + 8px);
  padding: 6px 10px;
  background: rgba(20, 20, 20, 0.95);
  color: #fff;
  font-size: 12px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  border-radius: 4px;
  white-space: nowrap;
  transform: translateX(-50%);
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.15s ease;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
}

.sp-progress__tooltip-chapter {
  display: block;
  max-width: 220px;
  overflow: hidden;
  color: rgba(255, 255, 255, 0.75);
  font-weight: 400;
  font-variant-numeric: normal;
  text-overflow: ellipsis;
}

@media (hover: hover) {
  .sp-progress-wrapper:hover .sp-progress__tooltip {
    opacity: 1;
  }
}

/* ============================================
   Control Buttons
   ============================================ */
.sp-control {
  background: none;
  border: none;
  color: rgba(255, 255, 255, 0.9);
  cursor: pointer;
  padding: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  transition: color 0.15s ease, transform 0.15s ease, background 0.15s ease;
  flex-shrink: 0;
  min-width: 44px;
  min-height: 44px;
}

@media (hover: hover) {
  .sp-control:hover {
    color: #fff;
    background: rgba(255, 255, 255, 0.1);
  }
}

.sp-control:active {
  transform: scale(0.92);
}

.sp-control:focus-visible {
  outline: 2px solid var(--sp-accent, #e50914);
  outline-offset: 2px;
}

.sp-control:disabled {
  opacity: 0.4;
  cursor: not-allowed;
  transform: none;
}

.sp-control:disabled:hover {
  background: none;
}

.sp-control svg {
  width: 24px;
  height: 24px;
  fill: currentColor;
  display: block;
}

.sp-control--small svg {
  width: 20px;
  height: 20px;
}

/* ============================================
   Spacer
   ============================================ */
.sp-spacer {
  flex: 1;
  min-width: 0;
}

/* ============================================
   Overflow Tray

   The wrapper is deliberately unpositioned: the strip is absolutely
   positioned against .sp-controls (the nearest positioned ancestor), so it
   spans the bar's width and sits directly above it instead of hanging off a
   44px button.

   The strip wraps horizontally and keeps overflow visible. A vertical menu of
   44px rows would be taller than a portrait phone player (211px at 375px wide,
   measured 2026-09-05) and a scrolling one would clip the popovers registered
   controls own.
   ============================================ */
.sp-overflow {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.sp-overflow-tray {
  position: absolute;
  bottom: 100%;
  left: 0;
  right: 0;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 4px;
  padding: 8px 12px;
  background: rgba(20, 20, 20, 0.95);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border-radius: 8px;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.4);
  overflow: visible;
  opacity: 0;
  visibility: hidden;
  transform: translateY(8px);
  transition: opacity 0.15s ease, transform 0.15s ease, visibility 0.15s;
  z-index: 20;
}

.sp-overflow-tray--open {
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
}

/* Beats a control's own inline style.display = '' on its next update(), so a
   control the fit took off screen stays off screen until the fit says
   otherwise. */
.sp-control--collapsed {
  display: none !important;
}

/* ============================================
   Time Display
   ============================================ */
.sp-time {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  color: rgba(255, 255, 255, 0.9);
  white-space: nowrap;
  padding: 0 4px;
  letter-spacing: 0.02em;
}

/* Live with DVR: reserve room for "-0:00" so the offset appearing on a
   scrub back, and blanking again at the edge, does not shift the bar. */
.sp-time--live {
  min-width: 5ch;
}

/* ============================================
   Volume Control
   ============================================ */
.sp-volume {
  display: flex;
  align-items: center;
  position: relative;
}

.sp-volume__slider-wrap {
  width: 0;
  overflow: hidden;
  transition: width 0.2s ease;
}

/* Both widths come from --sp-volume-slider-width on .sp-controls, which is also
   what the fit reserves for this control. focus-within is deliberately not
   gated on hover: a tap on the mute button focuses it, which is how the slider
   opens on a phone. */
@media (hover: hover) {
  .sp-volume:hover .sp-volume__slider-wrap {
    width: var(--sp-volume-slider-width);
  }
}

.sp-volume:focus-within .sp-volume__slider-wrap {
  width: var(--sp-volume-slider-width);
}

.sp-volume__slider {
  width: 64px;
  height: 3px;
  background: rgba(255, 255, 255, 0.3);
  border-radius: 1.5px;
  cursor: pointer;
  position: relative;
  margin: 0 8px 0 4px;
}

.sp-volume__level {
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  background: #fff;
  border-radius: inherit;
  transition: width 0.1s ease;
}

/* ============================================
   Live Indicator
   ============================================ */
/* Accent text uses --sp-accent-text, not --sp-accent: the brand red as TEXT
   is 4.38:1 on black and 3.84:1 on the menus' own rgba(20,20,20,.95), under
   the 4.5:1 WCAG AA wants for 11-13px labels. The lighter default clears it at
   6.4:1 and 5.7:1. --sp-accent keeps the brand red for progress fills, big
   play and focus rings, which are non-text and need only 3:1. A host that
   themes --sp-accent still colours this text - the chain reads its token
   first - so setting --sp-accent-text is only needed when that colour is too
   dark to read. */
.sp-live {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--sp-accent-text, var(--sp-accent, #ff4d57));
  /* Opaque, and no lighter than #202020, because this is the one place accent
     TEXT sits on the control bar rather than on a menu. The bar is a gradient
     over the picture - rgba(0, 0, 0, 0.8) at its darkest point, so about #333
     over a white frame - and --sp-accent-text is only ever derived against the
     menus (see contrast.ts). A translucent chip would let the frame through
     and drop a toned accent below 4.5:1; this one pins the surface at exactly
     the colour the tone was measured on. */
  background: #202020;
  cursor: pointer;
  padding: 6px 10px;
  border-radius: 4px;
  transition: background 0.15s ease, opacity 0.15s ease;
}

@media (hover: hover) {
  /* Darkens rather than lightens: the usual rgba(255, 255, 255, 0.1) would put
     the label on a surface lighter than the one its colour was toned for. */
  .sp-live:hover {
    background: #141414;
  }
}

.sp-live__dot {
  width: 8px;
  height: 8px;
  background: currentColor;
  border-radius: 50%;
  animation: sp-pulse 2s ease-in-out infinite;
}

.sp-live--behind {
  opacity: 0.6;
}

.sp-live--behind .sp-live__dot {
  animation: none;
}

.sp-live--behind span {
  text-decoration: underline;
  text-underline-offset: 2px;
}

/* Progress bar live mode: accent color for filled bar */
.sp-progress--live .sp-progress__filled {
  background: var(--sp-accent, #e50914);
}

@keyframes sp-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}

/* ============================================
   Quality / Settings Menu
   ============================================ */
.sp-quality {
  position: relative;
}

.sp-quality__btn {
  display: flex;
  align-items: center;
  gap: 4px;
}

.sp-quality__label {
  font-size: 12px;
  font-weight: 500;
  opacity: 0.9;
}

.sp-quality-menu {
  position: absolute;
  bottom: calc(100% + 8px);
  right: 0;
  /* Bounded to the player, see .sp-settings-panel. border-box because the
     bound is a content-box height by default and this menu adds 8px of padding
     top and bottom: at the 139px bound a 211px player gives, it rendered 155px
     and the host clipped the last 16px of it. */
  box-sizing: border-box;
  max-height: var(--sp-menu-max-height, none);
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  background: rgba(20, 20, 20, 0.95);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border-radius: 8px;
  padding: 8px 0;
  min-width: 150px;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.4);
  opacity: 0;
  visibility: hidden;
  transform: translateY(8px);
  transition: opacity 0.15s ease, transform 0.15s ease, visibility 0.15s;
  z-index: 20;
}

.sp-quality-menu--open {
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
}

.sp-quality-menu__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.8);
  cursor: pointer;
  transition: background 0.1s ease, color 0.1s ease;
}

.sp-quality-menu__item:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
}

.sp-quality-menu__item--active {
  color: var(--sp-accent-text, var(--sp-accent, #ff4d57));
}

.sp-quality-menu__check {
  width: 16px;
  height: 16px;
  fill: currentColor;
  margin-left: 8px;
  opacity: 0;
}

.sp-quality-menu__item--active .sp-quality-menu__check {
  opacity: 1;
}

/* ============================================
   Settings Menu (Gear Icon)
   ============================================ */
.sp-settings {
  position: relative;
}

.sp-settings__btn {
  display: flex;
  align-items: center;
}

.sp-settings-panel {
  position: absolute;
  bottom: calc(100% + 8px);
  right: 0;
  /* Bounded to the room above the control bar, written by the UI plugin's
     ResizeObserver as max(120px, container height - the bar's measured height
     - 16px). The bar is measured rather than assumed because its
     padding-bottom carries the safe-area inset in fullscreen, which moves the
     anchor these menus hang from. The Speed sub-panel is 253px (a
     37px header plus six 36px rows) against a 211px portrait phone player, so
     without this the host's overflow: hidden cuts off the Back header and the
     first three speeds and playback speed is unreachable (measured at 375x211
     on 2026-09-05). With the variable unset the panel behaves exactly as it
     did before.

     Not applied to .sp-overflow-tray: that one has to keep overflow visible so
     the popovers its adopted controls own are not clipped.

     border-box because max-height bounds the content box: .sp-settings-panel--main
     is this same element with 4px of padding top and bottom, so wherever the
     bound binds the main menu, it rendered 8px past it and the host clipped the
     difference. The --sub views set padding: 0 and were already exact, which is
     why the browser harness's speed-panel check could not see this. */
  box-sizing: border-box;
  max-height: var(--sp-menu-max-height, none);
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  background: rgba(20, 20, 20, 0.95);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border-radius: 8px;
  min-width: 200px;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.4);
  opacity: 0;
  visibility: hidden;
  transform: translateY(8px);
  transition: opacity 0.15s ease, transform 0.15s ease, visibility 0.15s;
  z-index: 20;
}

.sp-settings-panel--open {
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
}

/* Main menu rows */
.sp-settings-panel--main {
  padding: 4px 0;
}

.sp-settings-panel__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.9);
  cursor: pointer;
  transition: background 0.1s ease;
}

.sp-settings-panel__row:hover {
  background: rgba(255, 255, 255, 0.1);
}

.sp-settings-panel__label {
  font-weight: 500;
}

.sp-settings-panel__value {
  display: flex;
  align-items: center;
  gap: 4px;
  color: rgba(255, 255, 255, 0.6);
  font-size: 12px;
}

.sp-settings-panel__arrow {
  display: flex;
  align-items: center;
  transform: rotate(-90deg);
}

.sp-settings-panel__arrow svg {
  width: 16px;
  height: 16px;
  fill: currentColor;
}

/* Sub-menu panels */
.sp-settings-panel--sub {
  padding: 0;
}

.sp-settings-panel__header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  font-size: 13px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
  cursor: pointer;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  transition: background 0.1s ease;
}

.sp-settings-panel__header:hover {
  background: rgba(255, 255, 255, 0.1);
}

.sp-settings-panel__back {
  display: flex;
  align-items: center;
  transform: rotate(-90deg);
}

.sp-settings-panel__back svg {
  width: 16px;
  height: 16px;
  fill: currentColor;
}

.sp-settings-panel__header-label {
  flex: 1;
}

.sp-settings-panel__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.8);
  cursor: pointer;
  transition: background 0.1s ease, color 0.1s ease;
}

.sp-settings-panel__item:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
}

.sp-settings-panel__item--active {
  color: var(--sp-accent-text, var(--sp-accent, #ff4d57));
}

.sp-settings-panel__check {
  width: 16px;
  height: 16px;
  fill: currentColor;
  margin-left: 8px;
  opacity: 0;
}

.sp-settings-panel__check svg {
  width: 16px;
  height: 16px;
  fill: currentColor;
}

.sp-settings-panel__item--active .sp-settings-panel__check {
  opacity: 1;
}

/* ============================================
   Captions Button
   ============================================ */
.sp-captions--active {
  color: var(--sp-accent-text, var(--sp-accent, #ff4d57));
}

/* ============================================
   Cast Button States
   ============================================ */
.sp-cast--active {
  color: var(--sp-accent-text, var(--sp-accent, #ff4d57));
}

.sp-cast--unavailable {
  opacity: 0.4;
}

/* ============================================
   Big Play Button

   z-index 12 puts it above the gradient (5) and above the gestures plugin's
   tap surface (6), so a tap lands on the button and starts playback instead
   of being read as a tap-to-toggle-controls gesture - exactly how the control
   bar's play button (10) already behaves. It stays below the spinner (15) and
   the error overlay (25), both of which own the middle of the picture when
   they are up.

   Hidden with visibility, not opacity alone, so it takes no pointer events
   while it is away.
   ============================================ */
.sp-big-play {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 12;
  display: flex;
  align-items: center;
  justify-content: center;
  /* Comfortably past the 44px minimum touch target the control bar uses. */
  width: 72px;
  height: 72px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: var(--sp-accent, #e50914);
  color: #fff;
  cursor: pointer;
  opacity: 0;
  visibility: hidden;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.4);
  transition: opacity 0.2s ease, visibility 0.2s, transform 0.15s ease,
    background 0.15s ease;
}

.sp-big-play--visible {
  opacity: 1;
  visibility: visible;
}

.sp-big-play svg {
  width: 36px;
  height: 36px;
  fill: currentColor;
  /* Optical centring: the play triangle's mass sits left of the glyph box. */
  margin-left: 3px;
}

.sp-big-play:hover {
  transform: translate(-50%, -50%) scale(1.06);
}

.sp-big-play:active {
  transform: translate(-50%, -50%) scale(0.96);
}

.sp-big-play:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 3px;
}

/* ============================================
   Error Overlay
   ============================================ */
.sp-error-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.85);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 25;
  opacity: 0;
  visibility: hidden;
  transition: opacity 0.25s ease, visibility 0.25s;
}

.sp-error-overlay--visible {
  opacity: 1;
  visibility: visible;
}

.sp-error-overlay__content {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 24px;
  max-width: 360px;
}

.sp-error-overlay__icon {
  color: rgba(255, 255, 255, 0.7);
  margin-bottom: 16px;
}

.sp-error-overlay__icon svg {
  width: 48px;
  height: 48px;
  fill: currentColor;
}

/* Reconnecting: pulse the icon so the overlay reads as active work,
   not a dead-end error */
.sp-error-overlay--reconnecting .sp-error-overlay__icon {
  animation: sp-reconnect-pulse 1.2s ease-in-out infinite;
}

@keyframes sp-reconnect-pulse {
  0%, 100% { opacity: 0.4; }
  50% { opacity: 1; }
}

.sp-error-overlay__message {
  color: rgba(255, 255, 255, 0.9);
  font-size: 15px;
  line-height: 1.5;
  margin: 0 0 24px;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}

.sp-error-overlay__actions {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  justify-content: center;
}

.sp-error-overlay__retry {
  background: var(--sp-accent, #e50914);
  color: #fff;
  border: none;
  padding: 12px 24px;
  font-size: 14px;
  font-weight: 600;
  border-radius: 6px;
  cursor: pointer;
  min-width: 120px;
  min-height: 44px;
  transition: background 0.15s ease, transform 0.15s ease;
  font-family: inherit;
}

.sp-error-overlay__retry:hover {
  filter: brightness(1.1);
}

.sp-error-overlay__retry:active {
  transform: scale(0.96);
}

.sp-error-overlay__retry:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 2px;
}

.sp-error-overlay__dismiss {
  background: none;
  color: rgba(255, 255, 255, 0.7);
  border: 1px solid rgba(255, 255, 255, 0.3);
  padding: 12px 24px;
  font-size: 14px;
  font-weight: 500;
  border-radius: 6px;
  cursor: pointer;
  min-width: 100px;
  min-height: 44px;
  transition: color 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
  font-family: inherit;
}

.sp-error-overlay__dismiss:hover {
  color: #fff;
  border-color: rgba(255, 255, 255, 0.5);
}

.sp-error-overlay__dismiss:active {
  transform: scale(0.96);
}

.sp-error-overlay__dismiss:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 2px;
}

/* ============================================
   Keyboard Help Dialog
   ============================================ */

/* The dialog itself is a scrim over the whole player, rendered inside the
   player's container (never portalled to document.body) so container-scoped
   themes and the player's focus scoping keep applying to it. Above every
   other layer: menus sit at 20 and the error overlay at 25, and help must
   cover both. */
.sp-kbd-help {
  position: absolute;
  inset: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.6);
}

/* Bounded to the player's box so a short or narrow player still shows a
   usable dialog: the body below is the part that scrolls, and everything
   else stays pinned. */
.sp-kbd-help__panel {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: min(320px, calc(100% - 24px));
  max-height: calc(100% - 24px);
  background: rgba(20, 20, 20, 0.95);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border-radius: 8px;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.4);
}

.sp-kbd-help__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.sp-kbd-help__title {
  font-size: 13px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
}

.sp-kbd-help__close {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: rgba(255, 255, 255, 0.8);
  cursor: pointer;
}

.sp-kbd-help__close:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
}

.sp-kbd-help__close:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 2px;
}

.sp-kbd-help__close svg {
  width: 18px;
  height: 18px;
  fill: currentColor;
}

/* The bounded scrollable body: the list scrolls inside the panel while the
   header and its close button stay reachable. */
.sp-kbd-help__body {
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  padding: 8px 16px 12px;
}

.sp-kbd-help__row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 0;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.8);
}

.sp-kbd-help__keys {
  white-space: nowrap;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
}

.sp-kbd-help__action {
  text-align: right;
}

.sp-kbd-help__notes {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
}

.sp-kbd-help__note {
  margin: 0 0 4px;
  font-size: 12px;
  line-height: 1.4;
  color: rgba(255, 255, 255, 0.55);
}

.sp-kbd-help__note:last-child {
  margin-bottom: 0;
}

/* ============================================
   Buffering Indicator
   ============================================ */
.sp-buffering {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 15;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.2s ease;
}

.sp-buffering--visible {
  opacity: 1;
}

.sp-buffering svg {
  width: 48px;
  height: 48px;
  fill: rgba(255, 255, 255, 0.9);
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.3));
}

@keyframes sp-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.sp-spin {
  animation: sp-spin 0.8s linear infinite;
}

/* ============================================
   Reduced Motion
   ============================================ */
@media (prefers-reduced-motion: reduce) {
  .sp-gradient,
  .sp-controls,
  .sp-progress-wrapper,
  .sp-progress,
  .sp-progress__handle,
  .sp-progress__tooltip,
  .sp-control,
  .sp-volume__slider-wrap,
  .sp-quality-menu,
  .sp-overflow-tray,
  .sp-settings-panel,
  .sp-settings-panel__row,
  .sp-settings-panel__item,
  .sp-settings-panel__header,
  .sp-buffering,
  .sp-big-play,
  .sp-error-overlay,
  .sp-error-overlay__retry,
  .sp-error-overlay__dismiss {
    transition: none;
  }

  .sp-big-play:hover,
  .sp-big-play:active {
    transform: translate(-50%, -50%);
  }

  .sp-live__dot,
  .sp-spin {
    animation: none;
  }
}

/* ============================================
   CSS Custom Properties (Theming)
   ============================================

   Token defaults live at the use sites as var() fallbacks, not in a :root
   block. A :root declaration wrote --sp-accent, --sp-color, --sp-bg,
   --sp-control-height and --sp-icon-size into the HOST document, so mounting a
   player changed variables the page may own. A .sp-container declaration would
   be no better: the container rule wins for every descendant, so it would
   override a host that themes the player from its own :root. A var() fallback
   does neither - it applies only where nothing else defines the token.

   setTheme() writes the same names onto the player's container, which still
   wins over the fallbacks.

   --sp-accent-text is the accent applied to TEXT and active-state glyphs,
   split from --sp-accent because the same colour has to clear 4.5:1 there and
   only 3:1 as a fill. It falls back to --sp-accent, so a themed player needs
   it only when the host's accent is too dark to read against the controls;
   setTheme({ accentTextColor }) writes it, and accentTextTone() derives one.
   ============================================ */
`;var M={play:`<svg viewBox="0 0 24 24" fill="currentColor"><path d="${Tt.play}"/></svg>`,pause:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z"/></svg>',replay:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/></svg>',volumeHigh:`<svg viewBox="0 0 24 24" fill="currentColor"><path d="${Tt.volumeHigh}"/></svg>`,volumeLow:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/></svg>',volumeMute:`<svg viewBox="0 0 24 24" fill="currentColor"><path d="${Tt.volumeMuted}"/></svg>`,fullscreen:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>',exitFullscreen:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"/></svg>',pip:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 7h-8v6h8V7zm2-4H3c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H3V5h18v14z"/></svg>',exitPip:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 3H3c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H3V5h18v14zM9 9h6v2H9z"/></svg>',settings:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.14 12.94c.04-.31.06-.63.06-.94 0-.31-.02-.63-.06-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/></svg>',chromecast:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M1 18v3h3c0-1.66-1.34-3-3-3zm0-4v2c2.76 0 5 2.24 5 5h2c0-3.87-3.13-7-7-7zm0-4v2c4.97 0 9 4.03 9 9h2c0-6.08-4.93-11-11-11zm20-7H3c-1.1 0-2 .9-2 2v3h2V5h18v14h-7v2h7c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z"/></svg>',chromecastConnected:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M1 18v3h3c0-1.66-1.34-3-3-3zm0-4v2c2.76 0 5 2.24 5 5h2c0-3.87-3.13-7-7-7zm18-7H5v1.63c3.96 1.28 7.09 4.41 8.37 8.37H19V7zM1 10v2c4.97 0 9 4.03 9 9h2c0-6.08-4.93-11-11-11zm20-7H3c-1.1 0-2 .9-2 2v3h2V5h18v14h-7v2h7c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z"/></svg>',airplay:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 22h12l-6-6-6 6zM21 3H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h4v-2H3V5h18v12h-4v2h4c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z"/></svg>',captions:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 4H5c-1.11 0-2 .9-2 2v12c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm-8 7H9.5v-.5h-2v3h2V13H11v1c0 .55-.45 1-1 1H7c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1h3c.55 0 1 .45 1 1v1zm7 0h-1.5v-.5h-2v3h2V13H18v1c0 .55-.45 1-1 1h-3c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1h3c.55 0 1 .45 1 1v1z"/></svg>',captionsOff:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.5 5.5v13h-15v-13h15zM19 4H5c-1.11 0-2 .9-2 2v12c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2z"/></svg>',checkmark:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>',chevronUp:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 8l-6 6 1.41 1.41L12 10.83l4.59 4.58L18 14z"/></svg>',more:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>',chevronDown:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.59 8.59L12 13.17 7.41 8.59 6 10l6 6 6-6z"/></svg>',close:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>',keyboardHelp:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H8c0-2.21 1.79-4 4-4s4 1.79 4 4c0 .88-.36 1.68-.93 2.25z"/></svg>',spinner:'<svg viewBox="0 0 24 24" fill="currentColor" class="sp-spin"><path d="M12 4V2A10 10 0 0 0 2 12h2a8 8 0 0 1 8-8z"/></svg>',skipForward:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z"/></svg>',skipBack:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11 18V6l-8.5 6 8.5 6zm.5-6l8.5 6V6l-8.5 6z"/></svg>',forward10:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M18 13c0 3.31-2.69 6-6 6s-6-2.69-6-6 2.69-6 6-6v4l5-5-5-5v4c-4.42 0-8 3.58-8 8s3.58 8 8 8 8-3.58 8-8h-2z"/><path d="M10.9 16V11.73l-.72.36-.48-.86 1.48-.73h.85V16h-1.13zm2.77-2.14c0-.66.13-1.2.38-1.6.26-.41.66-.62 1.2-.62.55 0 .95.21 1.21.62.25.4.38.94.38 1.6 0 .67-.13 1.2-.38 1.61-.26.41-.66.61-1.21.61-.54 0-.94-.2-1.2-.61-.25-.41-.38-.94-.38-1.61zm1.12 0c0 .45.05.79.15 1.03.1.23.26.35.48.35s.38-.12.49-.35c.1-.24.15-.58.15-1.03s-.05-.78-.15-1.02c-.11-.23-.27-.35-.49-.35s-.38.12-.48.35c-.1.24-.15.57-.15 1.02z"/></svg>',replay10:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/><path d="M10.9 16V11.73l-.72.36-.48-.86 1.48-.73h.85V16h-1.13zm2.77-2.14c0-.66.13-1.2.38-1.6.26-.41.66-.62 1.2-.62.55 0 .95.21 1.21.62.25.4.38.94.38 1.6 0 .67-.13 1.2-.38 1.61-.26.41-.66.61-1.21.61-.54 0-.94-.2-1.2-.61-.25-.41-.38-.94-.38-1.61zm1.12 0c0 .45.05.79.15 1.03.1.23.26.35.48.35s.38-.12.49-.35c.1-.24.15-.58.15-1.03s-.05-.78-.15-1.02c-.11-.23-.27-.35-.49-.35s-.38.12-.48.35c-.1.24-.15.57-.15 1.02z"/></svg>',error:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg>'};function w(i,e,t){let n=document.createElement(i);if(e)for(let[r,s]of Object.entries(e))r==="className"?n.className=s:n.setAttribute(r,s);if(t)for(let r of t)typeof r=="string"?n.appendChild(document.createTextNode(r)):n.appendChild(r);return n}function ne(i,e,t){let n=w("button",{className:`sp-control ${i}`,"aria-label":e,type:"button"});return ie(n,t),n}function Y(i){return i.querySelector("video")}function Mt(i){for(;i.firstChild;)i.removeChild(i.firstChild)}var Hr=new WeakMap;function ie(i,e){return Hr.get(i)===e?!1:(i.innerHTML=e,Hr.set(i,e),!0)}function X(i,e,t){return i.getAttribute(e)===t?!1:(i.setAttribute(e,t),!0)}function pn(i,e){if(e.duration===1/0){let s=i.getState("source");return s&&i.emit("media:load-request",{src:s.src,autoplay:!0}),null}let t=i.getPlugin("hls-provider")?.getPlaylistStart?.(),n=e.seekable,r=typeof t=="number"&&Number.isFinite(t)&&t>=0&&t<e.duration?t:n&&n.length>0?n.start(0):0;return e.currentTime=r,r}var Ct=class{constructor(e){this.clickHandler=()=>{this.toggle()};this.api=e,this.el=ne("sp-play","Play",M.play),this.el.addEventListener("click",this.clickHandler)}render(){return this.el}update(){let e=this.api.getState("playing"),t=this.api.getState("ended"),n,r;t?(n=M.replay,r="Replay"):e?(n=M.pause,r="Pause"):(n=M.play,r="Play"),ie(this.el,n),X(this.el,"aria-label",r)}toggle(){let e=Y(this.api.container);if(!e)return;if(this.api.getState("ended")){let n=pn(this.api,e);if(n===null)return;this.api.emit("playback:seeking",{time:n}),e.play().catch(()=>{})}else e.paused?e.play().catch(()=>{}):e.pause()}destroy(){this.el.removeEventListener("click",this.clickHandler),this.el.remove()}};var _t=class{constructor(e,t){this.hasStarted=!1;this.lastSource=void 0;this.clickHandler=()=>{this.start()};this.api=e,this.hasOverlayProbe=typeof t=="function",this.isOverlayVisible=t??(()=>!1);let n=document.createElement("button");n.className="sp-big-play",n.setAttribute("type","button"),n.setAttribute("aria-label","Play"),ie(n,M.play),n.addEventListener("click",this.clickHandler),this.el=n}render(){return this.el}update(){let e=this.api.getState("playing"),t=Y(this.api.container),n=this.hasEnded(t),r=this.api.getState("currentTime"),s=this.api.getState("playbackState"),a=this.api.getState("error"),c=this.api.getState("source");c!==this.lastSource&&(this.lastSource=c,this.hasStarted=!1),e&&(this.hasStarted=!0);let l;(this.hasOverlayProbe?this.isOverlayVisible():a)||s==="loading"||e||t&&!t.paused?l=!1:n?l=!0:this.hasStarted||r!==0?l=!1:l=s==="idle"||s==="ready",ie(this.el,n?M.replay:M.play),X(this.el,"aria-label",n?"Replay":"Play"),this.el.classList.toggle("sp-big-play--visible",l)}hasEnded(e){return e?e.ended:!!this.api.getState("ended")}start(){let e=Y(this.api.container);e&&(e.ended&&pn(this.api,e)===null||e.play().catch(()=>{}))}destroy(){this.el.removeEventListener("click",this.clickHandler),this.el.remove()}};var At=class{constructor(){this.config=null;this.loaded=!1;this.el=w("div",{className:"sp-thumbnail-preview"}),this.img=w("div",{className:"sp-thumbnail-preview__img"}),this.el.appendChild(this.img)}getElement(){return this.el}setConfig(e){if(this.config=e,this.loaded=!1,e){this.img.style.width=`${e.width}px`,this.img.style.height=`${e.height}px`,this.el.style.width=`${e.width}px`,this.el.style.height=`${e.height}px`;let t=new Image;t.onload=()=>{this.loaded=!0},t.onerror=()=>{this.config=null,this.loaded=!1},t.src=e.src}}show(e,t){if(!this.config||!this.loaded){this.el.style.display="none";return}let{src:n,width:r,height:s,columns:a,interval:c}=this.config,l=Math.floor(e/c),d=l%a,y=Math.floor(l/a);this.img.style.backgroundImage=`url(${n})`,this.img.style.backgroundPosition=`-${d*r}px -${y*s}px`,this.img.style.backgroundSize=`${a*r}px auto`,this.img.style.width=`${r}px`,this.img.style.height=`${s}px`,this.el.style.left=`${t*100}%`,this.el.style.display=""}hide(){this.el.style.display="none"}isConfigured(){return this.config!==null}destroy(){this.el.remove()}};var rs=new WeakMap,Vn=new WeakMap;function Dr(i,e){Vn.set(i,e);let t=rs.get(i);return t&&e.setFactory(t.factory),()=>{Vn.get(i)===e&&Vn.delete(i)}}var is=new Set(["ArrowLeft","ArrowRight","Home","End"]),Rt=class{constructor(e,t={}){this.isDragging=!1;this.lastSeekTime=0;this.seekThrottleMs=100;this.wasPlayingBeforeDrag=!1;this.renderedChapters=null;this.renderedDuration=0;this.extension=null;this.detachTimelineHost=null;this.extensionDragging=!1;this.extensionEditing=!1;this.onMouseDown=e=>{if(this.isExtensionInput(e))return;e.preventDefault(),this.extension?.onSeekStart();let t=Y(this.api.container);this.wasPlayingBeforeDrag=t?!t.paused:!1,this.isDragging=!0,this.el.classList.add("sp-progress--dragging"),this.lastSeekTime=0,this.seek(e.clientX,!0)};this.onDocMouseMove=e=>{this.isDragging&&(this.seek(e.clientX),this.updateVisualPosition(e.clientX))};this.onMouseUp=e=>{if(this.isDragging&&(this.seek(e.clientX,!0),this.isDragging=!1,this.el.classList.remove("sp-progress--dragging"),this.extension?.onSeekEnd(),this.wasPlayingBeforeDrag)){let t=Y(this.api.container);if(t&&t.paused){let n=()=>{t.removeEventListener("seeked",n),t.play().catch(()=>{})};t.addEventListener("seeked",n)}}};this.onTouchStart=e=>{if(this.isExtensionInput(e))return;e.preventDefault(),this.extension?.onSeekStart();let t=Y(this.api.container);this.wasPlayingBeforeDrag=t?!t.paused:!1,this.isDragging=!0,this.el.classList.add("sp-progress--dragging"),this.lastSeekTime=0,this.seek(e.touches[0].clientX,!0)};this.onDocTouchMove=e=>{this.isDragging&&(e.preventDefault(),this.seek(e.touches[0].clientX),this.updateVisualPosition(e.touches[0].clientX))};this.onTouchEnd=e=>{if(this.isDragging){let t=e.changedTouches?.[0]?.clientX;if(t!==void 0&&this.seek(t,!0),this.isDragging=!1,this.el.classList.remove("sp-progress--dragging"),this.extension?.onSeekEnd(),this.wasPlayingBeforeDrag){let n=Y(this.api.container);if(n&&n.paused){let r=()=>{n.removeEventListener("seeked",r),n.play().catch(()=>{})};n.addEventListener("seeked",r)}}this.tooltip.style.opacity="",this.thumbnailPreview.hide()}};this.onMouseMove=e=>{this.isExtensionInput(e)||this.updateTooltip(e.clientX)};this.onMouseLeave=()=>{this.isDragging||(this.tooltip.style.opacity="",this.thumbnailPreview.hide())};this.onKeyDown=e=>{let t=Y(this.api.container);if(t&&is.has(e.key)){this.extension?.onSeekStart();try{this.applyKeyboardSeek(e,t)}finally{this.extension?.onSeekEnd()}}};this.api=e,this.options=t,this.wrapper=w("div",{className:"sp-progress-wrapper"}),this.el=w("div",{className:"sp-progress"});let n=w("div",{className:"sp-progress__track"});this.buffered=w("div",{className:"sp-progress__buffered"}),this.filled=w("div",{className:"sp-progress__filled"}),this.markers=w("div",{className:"sp-progress__markers"}),this.handle=w("div",{className:"sp-progress__handle"}),this.tooltip=w("div",{className:"sp-progress__tooltip"}),this.tooltip.textContent="0:00",this.thumbnailPreview=new At,n.appendChild(this.buffered),n.appendChild(this.filled),n.appendChild(this.markers),n.appendChild(this.handle),this.el.appendChild(n),this.el.appendChild(this.thumbnailPreview.getElement()),this.el.appendChild(this.tooltip),this.wrapper.appendChild(this.el),this.extensionLayer=w("div",{className:"sp-progress__extension"}),this.wrapper.appendChild(this.extensionLayer),this.el.setAttribute("role","slider"),this.el.setAttribute("aria-label","Seek"),this.el.setAttribute("aria-valuemin","0"),this.el.setAttribute("aria-valuemax","0"),this.el.setAttribute("aria-valuenow","0"),this.el.setAttribute("aria-valuetext","0:00"),this.el.setAttribute("tabindex","0"),this.wrapper.addEventListener("mousedown",this.onMouseDown),this.wrapper.addEventListener("mousemove",this.onMouseMove),this.wrapper.addEventListener("mouseleave",this.onMouseLeave),this.wrapper.addEventListener("touchstart",this.onTouchStart,{passive:!1}),this.el.addEventListener("keydown",this.onKeyDown),document.addEventListener("mousemove",this.onDocMouseMove),document.addEventListener("mouseup",this.onMouseUp),document.addEventListener("touchmove",this.onDocTouchMove,{passive:!1}),document.addEventListener("touchend",this.onTouchEnd),document.addEventListener("touchcancel",this.onTouchEnd),this.detachTimelineHost=Dr(this.api.container,{setFactory:r=>this.mountExtension(r)})}mountExtension(e){if(this.extension&&(this.extension.destroy(),this.extension=null,this.setExtensionDragging(!1),this.setExtensionEditing(!1),Mt(this.extensionLayer)),!e)return;let t={element:this.extensionLayer,getRailRect:()=>this.el.getBoundingClientRect(),setEditing:n=>this.setExtensionEditing(n),setDragging:n=>this.setExtensionDragging(n)};this.extension=e(t),this.extension.update()}isTimelineEditing(){return this.extensionEditing}setExtensionEditing(e){this.extensionEditing!==e&&(this.extensionEditing=e,this.wrapper.classList.toggle("sp-progress-wrapper--editing",e),e&&this.show(),this.options.onEditingChange?.(e))}setExtensionDragging(e){this.extensionDragging!==e&&(this.extensionDragging=e,this.wrapper.classList.toggle("sp-progress-wrapper--ext-dragging",e),e?(this.isDragging=!1,this.el.classList.remove("sp-progress--dragging"),this.tooltip.style.opacity="0",this.thumbnailPreview.hide()):this.tooltip.style.opacity="")}isExtensionInput(e){if(this.extensionDragging)return!0;let t=e.target;return t instanceof Node&&this.extensionLayer.contains(t)}render(){return this.wrapper}show(){this.wrapper.classList.add("sp-progress-wrapper--visible")}hide(){this.wrapper.classList.remove("sp-progress-wrapper--visible")}setThumbnails(e){this.thumbnailPreview.setConfig(e)}update(){let e=this.api.getState("currentTime")||0,t=this.api.getState("duration")||0,n=this.api.getState("buffered"),r=this.api.getState("live"),s=this.api.getState("seekableRange"),a=this.api.getState("thumbnails");if(a&&!this.thumbnailPreview.isConfigured()&&this.thumbnailPreview.setConfig(a),this.el.classList.toggle("sp-progress--live",!!r),this.updateMarkers(t,r,s),r&&s){let c=s.end-s.start;if(c>0){let l=(e-s.start)/c*100;this.filled.style.width=`${Math.max(0,Math.min(100,l))}%`,this.handle.style.left=`${Math.max(0,Math.min(100,l))}%`}if(n&&n.length>0){let l=s.end-s.start;if(l>0){let y=(n.end(n.length-1)-s.start)/l*100;this.buffered.style.width=`${Math.max(0,Math.min(100,y))}%`}}this.el.setAttribute("aria-valuemax",String(Math.floor(s.end))),this.el.setAttribute("aria-valuenow",String(Math.floor(e))),this.el.setAttribute("aria-valuetext",`${Math.floor(s.end-e)} seconds behind live`)}else if(t>0){let c=e/t*100;if(this.filled.style.width=`${c}%`,this.handle.style.left=`${c}%`,n&&n.length>0){let d=n.end(n.length-1)/t*100;this.buffered.style.width=`${d}%`}this.el.setAttribute("aria-valuemax",String(Math.floor(t))),this.el.setAttribute("aria-valuenow",String(Math.floor(e))),this.el.setAttribute("aria-valuetext",_e(e))}this.extension?.update()}chapterLabelAt(e){let t=this.api.getState("chapters")??[];for(let n=t.length-1;n>=0;n--){let r=t[n];if(e<r.time)continue;let s=t[n+1],a=r.endTime??(s?s.time:1/0);return e<a?r.label:null}return null}updateMarkers(e,t,n){let r=this.api.getState("chapters")??[],s=t?n?n.end-n.start:0:e;if(r.length===0||s<=0){this.renderedChapters!==null&&(this.markers.textContent="",this.renderedChapters=null,this.renderedDuration=0);return}if(r===this.renderedChapters&&s===this.renderedDuration)return;let a=t&&n?n.start:0;this.markers.textContent="";for(let c of r){if(c.time<=a)continue;let l=(c.time-a)/s*100;if(l<=0||l>=100)continue;let d=w("div",{className:"sp-progress__marker"});d.style.left=`${l}%`,d.title=c.label,this.markers.appendChild(d)}this.renderedChapters=r,this.renderedDuration=s}getTimeFromPosition(e){let t=this.el.getBoundingClientRect(),n=Math.max(0,Math.min(1,(e-t.left)/t.width)),r=this.api.getState("live"),s=this.api.getState("seekableRange");if(r&&s){let l=s.end-s.start,d=s.start+n*l;return Number.isFinite(d)?d:null}let a=this.api.getState("duration")||0,c=n*a;return Number.isFinite(c)?c:null}updateTooltip(e){let t=this.el.getBoundingClientRect(),n=Math.max(0,Math.min(1,(e-t.left)/t.width)),r=this.getTimeFromPosition(e)??0,s=this.api.getState("live"),a=this.api.getState("seekableRange");if(s&&a){let l=a.end-r;this.tooltip.textContent=$e(l)}else this.tooltip.textContent=_e(r);let c=this.chapterLabelAt(r);if(c){let l=w("span",{className:"sp-progress__tooltip-chapter"});l.textContent=c,this.tooltip.appendChild(l)}this.tooltip.style.left=`${n*100}%`,this.thumbnailPreview.isConfigured()&&this.thumbnailPreview.show(r,n)}updateVisualPosition(e){let t=this.el.getBoundingClientRect(),n=Math.max(0,Math.min(1,(e-t.left)/t.width));this.filled.style.width=`${n*100}%`,this.handle.style.left=`${n*100}%`}applyKeyboardSeek(e,t){let r=this.api.getState("live"),s=this.api.getState("seekableRange");if(r&&s)switch(e.key){case"ArrowLeft":e.preventDefault(),t.currentTime=Math.max(s.start,t.currentTime-5);break;case"ArrowRight":e.preventDefault(),t.currentTime=Math.min(s.end,t.currentTime+5);break;case"Home":e.preventDefault(),t.currentTime=s.start;break;case"End":e.preventDefault(),t.currentTime=s.end;break}else{let a=this.api.getState("duration")||0;switch(e.key){case"ArrowLeft":e.preventDefault(),t.currentTime=Math.max(0,t.currentTime-5);break;case"ArrowRight":e.preventDefault(),t.currentTime=Math.min(a,t.currentTime+5);break;case"Home":e.preventDefault(),t.currentTime=0;break;case"End":e.preventDefault(),t.currentTime=a;break}}this.api.emit("playback:seeking",{time:t.currentTime})}seek(e,t=!1){let n=Y(this.api.container);if(!n)return;let r=Date.now();if(!t&&this.isDragging&&r-this.lastSeekTime<this.seekThrottleMs)return;this.lastSeekTime=r;let s=this.getTimeFromPosition(e);s!==null&&Number.isFinite(s)&&(n.currentTime=s,t&&this.api.emit("playback:seeking",{time:s}))}destroy(){this.detachTimelineHost?.(),this.detachTimelineHost=null,this.extension?.destroy(),this.extension=null,this.wrapper.removeEventListener("mousedown",this.onMouseDown),this.wrapper.removeEventListener("mousemove",this.onMouseMove),this.wrapper.removeEventListener("mouseleave",this.onMouseLeave),this.wrapper.removeEventListener("touchstart",this.onTouchStart),this.el.removeEventListener("keydown",this.onKeyDown),document.removeEventListener("mousemove",this.onDocMouseMove),document.removeEventListener("mouseup",this.onMouseUp),document.removeEventListener("touchmove",this.onDocTouchMove),document.removeEventListener("touchend",this.onTouchEnd),document.removeEventListener("touchcancel",this.onTouchEnd),this.thumbnailPreview.destroy(),this.wrapper.remove()}};var Ht=class{constructor(e){this.api=e,this.el=w("div",{className:"sp-time"}),this.el.setAttribute("aria-live","off")}render(){return this.el}update(){let e=this.api.getState("live"),t=this.api.getState("currentTime")||0,n=this.api.getState("duration")||0;if(e){let r=this.api.getState("seekableRange"),s=this.api.getState("liveEdge");this.el.classList.toggle("sp-time--live",!!r),this.el.style.display=r?"":"none";let a=r&&!s?$e(r.end-t):"LIVE";this.setText(a==="LIVE"?"":a)}else this.el.classList.remove("sp-time--live"),this.el.style.display="",this.setText(`${_e(t)} / ${_e(n)}`)}setText(e){this.el.textContent!==e&&(this.el.textContent=e),e?this.el.removeAttribute("aria-hidden"):this.el.setAttribute("aria-hidden","true")}destroy(){this.el.remove()}};var Dt=class{constructor(e){this.isDragging=!1;this.onMouseDown=e=>{e.preventDefault(),this.isDragging=!0,this.setVolume(this.getVolumeFromPosition(e.clientX))};this.onDocMouseMove=e=>{this.isDragging&&this.setVolume(this.getVolumeFromPosition(e.clientX))};this.onMouseUp=()=>{this.isDragging=!1};this.onTouchStart=e=>{e.preventDefault(),this.isDragging=!0,this.setVolume(this.getVolumeFromPosition(e.touches[0].clientX))};this.onDocTouchMove=e=>{this.isDragging&&(e.preventDefault(),this.setVolume(this.getVolumeFromPosition(e.touches[0].clientX)))};this.onTouchEnd=()=>{this.isDragging=!1};this.onKeyDown=e=>{let t=Y(this.api.container);if(!t)return;let n=.1;switch(e.key){case"ArrowUp":case"ArrowRight":e.preventDefault(),this.setVolume(t.volume+n);break;case"ArrowDown":case"ArrowLeft":e.preventDefault(),this.setVolume(t.volume-n);break}};this.api=e,this.el=w("div",{className:"sp-volume"}),this.btn=w("button",{className:"sp-control sp-volume__btn","aria-label":"Mute",type:"button"}),this.btn.innerHTML=M.volumeHigh,this.btn.onclick=()=>this.toggleMute();let t=w("div",{className:"sp-volume__slider-wrap"});this.slider=w("div",{className:"sp-volume__slider"}),this.slider.setAttribute("role","slider"),this.slider.setAttribute("aria-label","Volume"),this.slider.setAttribute("aria-valuemin","0"),this.slider.setAttribute("aria-valuemax","100"),this.slider.setAttribute("tabindex","0"),this.level=w("div",{className:"sp-volume__level"}),this.slider.appendChild(this.level),t.appendChild(this.slider),this.el.appendChild(this.btn),this.el.appendChild(t),this.slider.addEventListener("mousedown",this.onMouseDown),this.slider.addEventListener("touchstart",this.onTouchStart,{passive:!1}),this.slider.addEventListener("keydown",this.onKeyDown),document.addEventListener("mousemove",this.onDocMouseMove),document.addEventListener("mouseup",this.onMouseUp),document.addEventListener("touchmove",this.onDocTouchMove,{passive:!1}),document.addEventListener("touchend",this.onTouchEnd),document.addEventListener("touchcancel",this.onTouchEnd)}render(){return this.el}update(){let e=this.api.getState("volume")??1,t=this.api.getState("muted")??!1,n,r;t||e===0?(n=M.volumeMute,r="Unmute"):e<.5?(n=M.volumeLow,r="Mute"):(n=M.volumeHigh,r="Mute"),ie(this.btn,n),X(this.btn,"aria-label",r);let s=t?0:e,a=`${s*100}%`;this.level.style.width!==a&&(this.level.style.width=a);let c=Math.round(s*100);X(this.slider,"aria-valuenow",String(c)),X(this.slider,"aria-valuetext",`${c}%`)}toggleMute(){let e=Y(this.api.container);e&&(e.muted=!e.muted)}setVolume(e){let t=Y(this.api.container);if(!t)return;let n=Math.max(0,Math.min(1,e));t.volume=n,n>0&&t.muted&&(t.muted=!1)}getVolumeFromPosition(e){let t=this.slider.getBoundingClientRect();return Math.max(0,Math.min(1,(e-t.left)/t.width))}destroy(){this.slider.removeEventListener("mousedown",this.onMouseDown),this.slider.removeEventListener("touchstart",this.onTouchStart),this.slider.removeEventListener("keydown",this.onKeyDown),document.removeEventListener("mousemove",this.onDocMouseMove),document.removeEventListener("mouseup",this.onMouseUp),document.removeEventListener("touchmove",this.onDocTouchMove),document.removeEventListener("touchend",this.onTouchEnd),document.removeEventListener("touchcancel",this.onTouchEnd),this.el.remove()}};var It=class{constructor(e){this.handleClick=()=>{this.seekToLive()};this.handleKeyDown=e=>{(e.key==="Enter"||e.key===" ")&&(e.preventDefault(),this.seekToLive())};this.api=e,this.el=w("div",{className:"sp-live"}),this.dot=w("div",{className:"sp-live__dot"}),this.label=document.createElement("span"),this.label.textContent="LIVE",this.el.appendChild(this.dot),this.el.appendChild(this.label),this.el.setAttribute("role","button"),this.el.setAttribute("aria-label","Live broadcast - currently at live edge"),this.el.setAttribute("tabindex","0"),this.el.addEventListener("click",this.handleClick),this.el.addEventListener("keydown",this.handleKeyDown)}render(){return this.el}update(){let e=this.api.getState("live"),t=this.api.getState("liveEdge");this.el.style.display=e?"":"none",t?(this.el.classList.remove("sp-live--behind"),this.label.textContent="LIVE",this.dot.setAttribute("aria-hidden","true"),this.el.setAttribute("aria-label","Live broadcast - currently at live edge")):(this.el.classList.add("sp-live--behind"),this.label.textContent="GO LIVE",this.dot.setAttribute("aria-hidden","true"),this.el.setAttribute("aria-label","Live broadcast - behind live edge, click to seek to live"))}seekToLive(){this.api.emit("live:seektolive",void 0)}destroy(){this.el.removeEventListener("click",this.handleClick),this.el.removeEventListener("keydown",this.handleKeyDown),this.el.remove()}};var Nt=class{constructor(e){this.isOpen=!1;this.lastQualitiesJson="";this.api=e,this.el=w("div",{className:"sp-quality"}),this.btn=ne("sp-quality__btn","Quality",M.settings),this.btnLabel=w("span",{className:"sp-quality__label"}),this.btnLabel.textContent="Auto",this.btn.appendChild(this.btnLabel),this.btn.addEventListener("click",t=>{t.stopPropagation(),this.toggle()}),this.menu=w("div",{className:"sp-quality-menu"}),this.menu.setAttribute("role","menu"),this.menu.addEventListener("click",t=>{t.stopPropagation()}),this.el.appendChild(this.btn),this.el.appendChild(this.menu),this.closeHandler=t=>{this.el.contains(t.target)||this.close()},document.addEventListener("click",this.closeHandler)}render(){return this.el}update(){let e=this.api.getState("qualities")||[],t=this.api.getState("currentQuality");this.el.style.display=e.length>0?"":"none",e.length===0&&this.isOpen&&this.close(),this.btnLabel.textContent=t?.label||"Auto";let n=JSON.stringify(e.map(s=>s.id)),r=t?.id||"auto";n!==this.lastQualitiesJson&&(this.lastQualitiesJson=n,this.rebuildMenu(e)),this.updateActiveStates(r)}rebuildMenu(e){this.menu.innerHTML="";let t=this.createMenuItem("Auto","auto");this.menu.appendChild(t);let n=[...e].sort((r,s)=>s.height-r.height);for(let r of n){if(r.id==="auto")continue;let s=this.createMenuItem(r.label,r.id);this.menu.appendChild(s)}}updateActiveStates(e){this.menu.querySelectorAll(".sp-quality-menu__item").forEach(n=>{let s=n.getAttribute("data-quality-id")===e;n.classList.toggle("sp-quality-menu__item--active",s)})}createMenuItem(e,t){let n=w("div",{className:"sp-quality-menu__item"});n.setAttribute("role","menuitem"),n.setAttribute("data-quality-id",t);let r=w("span",{className:"sp-quality-menu__label"});return r.textContent=e,n.appendChild(r),n.addEventListener("click",s=>{s.preventDefault(),s.stopPropagation(),this.selectQuality(t)}),n}selectQuality(e){this.api.emit("quality:select",{quality:e,auto:e==="auto"}),this.close()}toggle(){this.isOpen?this.close():this.open()}open(){this.isOpen=!0,this.menu.classList.add("sp-quality-menu--open"),this.btn.setAttribute("aria-expanded","true")}close(){this.isOpen=!1,this.menu.classList.remove("sp-quality-menu--open"),this.btn.setAttribute("aria-expanded","false")}isMenuOpen(){return this.isOpen}destroy(){document.removeEventListener("click",this.closeHandler),this.el.remove()}};function ss(){if(typeof navigator>"u")return!1;let i=navigator.userAgent;return/Chrome/.test(i)&&!/Edge|Edg/.test(i)}function as(){return typeof HTMLVideoElement>"u"?!1:typeof HTMLVideoElement.prototype.webkitShowPlaybackTargetPicker=="function"}var pt=class{constructor(e,t){this.api=e,this.type=t,this.supported=t==="chromecast"?ss():as();let n=t==="chromecast"?M.chromecast:M.airplay,r=t==="chromecast"?"Cast":"AirPlay";this.el=ne(`sp-cast sp-cast--${t}`,r,n),this.el.addEventListener("click",()=>this.handleClick()),this.supported||(this.el.style.display="none")}render(){return this.el}update(){if(!this.supported){this.el.style.display="none";return}if(this.type==="chromecast"){let e=this.api.getState("chromecastAvailable"),t=this.api.getState("chromecastActive");this.el.style.display="",this.el.disabled=!e&&!t,this.el.classList.toggle("sp-cast--active",!!t),this.el.classList.toggle("sp-cast--unavailable",!e&&!t),t?(ie(this.el,M.chromecastConnected),X(this.el,"aria-label","Stop casting")):(ie(this.el,M.chromecast),X(this.el,"aria-label",e?"Cast":"No Cast devices found"))}else{let e=this.api.getState("airplayActive");this.el.style.display="",this.el.disabled=!1,this.el.classList.toggle("sp-cast--active",!!e),this.el.classList.remove("sp-cast--unavailable"),X(this.el,"aria-label",e?"Stop AirPlay":"AirPlay")}}handleClick(){this.type==="chromecast"?this.handleChromecast():this.handleAirPlay()}handleChromecast(){let e=this.api.getPlugin("chromecast");e&&(e.isConnected()?e.endSession():e.requestSession().catch(()=>{}))}async handleAirPlay(){let e=this.api.getPlugin("airplay");e?await e.showPicker():Y(this.api.container)?.webkitShowPlaybackTargetPicker?.()}destroy(){this.el.remove()}};var Ot=class{constructor(e){this.clickHandler=()=>{this.toggle().catch(()=>{})};this.api=e;let t=document.createElement("video");this.supported="pictureInPictureEnabled"in document||"webkitSetPresentationMode"in t,this.el=ne("sp-pip","Picture-in-Picture",M.pip),this.el.addEventListener("click",this.clickHandler),this.supported?(this.el.disabled=!0,this.el.setAttribute("aria-disabled","true")):this.el.style.display="none"}render(){return this.el}isMediaReady(){let e=Y(this.api.container);return!!e&&e.readyState>=HTMLMediaElement.HAVE_METADATA}update(){if(!this.supported)return;let e=!!this.api.getState("pip"),t=e||this.isMediaReady();this.el.disabled=!t,X(this.el,"aria-disabled",String(!t)),ie(this.el,e?M.exitPip:M.pip),X(this.el,"aria-label",e?"Exit Picture-in-Picture":"Picture-in-Picture"),this.el.classList.toggle("sp-pip--active",e)}async toggle(){let e=Y(this.api.container);if(!e){this.api.logger.warn("PiP: video element not found");return}let t=document.pictureInPictureElement===e||e.webkitPresentationMode==="picture-in-picture";if(!t&&e.readyState<HTMLMediaElement.HAVE_METADATA){this.api.logger.debug("PiP: ignored, media not ready",{readyState:e.readyState});return}try{t?(document.pictureInPictureElement?await document.exitPictureInPicture():e.webkitSetPresentationMode&&e.webkitSetPresentationMode("inline"),this.api.logger.debug("PiP: exited")):(e.requestPictureInPicture?await e.requestPictureInPicture():e.webkitSetPresentationMode&&e.webkitSetPresentationMode("picture-in-picture"),this.api.logger.debug("PiP: entered"))}catch(n){let r=n instanceof Error?n.message:String(n);this.api.logger.warn("PiP: failed",{error:r})}}destroy(){this.el.removeEventListener("click",this.clickHandler),this.el.remove()}};var Ft=class{constructor(e){this.clickHandler=()=>{this.toggle()};this.api=e,this.el=ne("sp-fullscreen","Fullscreen",M.fullscreen),this.el.addEventListener("click",this.clickHandler)}render(){return this.el}update(){this.api.getState("fullscreen")?(ie(this.el,M.exitFullscreen),X(this.el,"aria-label","Exit fullscreen")):(ie(this.el,M.fullscreen),X(this.el,"aria-label","Fullscreen"))}async toggle(){let e=this.api.container;try{Qe(e)?await Ye(e):await je(e)}catch{}}destroy(){this.el.removeEventListener("click",this.clickHandler),this.el.remove()}};var Bt=class{constructor(){this.el=w("div",{className:"sp-spacer"})}render(){return this.el}update(){}destroy(){this.el.remove()}};function os(i){if(!i)return"Something went wrong.";let e=i.code;if(e)switch(e){case"MEDIA_NETWORK_ERROR":return"Having trouble connecting. Check your internet and try again.";case"MEDIA_DECODE_ERROR":return"This video can't be played right now.";case"SOURCE_LOAD_FAILED":case"SOURCE_NOT_SUPPORTED":case"PROVIDER_NOT_FOUND":return"Unable to load video. Please try again.";case"PLAYBACK_FAILED":return"Playback stopped unexpectedly. Please try again.";case"MEDIA_APPEND_ERROR":return"Video playback was interrupted. Please try again.";case"MEDIA_BUFFER_FULL":return"Your device is low on video memory. Close other apps or tabs and try again.";case"PLAYLIST_INVALID":return"The stream is temporarily unavailable. Please try again."}let t=i.message?.toLowerCase()||"";return t.includes("network")||t.includes("timeout")||t.includes("fetch")||t.includes("connection")?"Having trouble connecting. Check your internet and try again.":t.includes("manifest")?"Unable to load video. Please try again.":t.includes("decode")||t.includes("media")||t.includes("format")||t.includes("codec")?"This video can't be played right now.":t.includes("not found")||t.includes("404")||t.includes("source")||t.includes("not supported")?"Video not found.":"Something went wrong."}var Vt=class{constructor(e){this.visible=!1;this.lastSource=null;this.handleRetry=()=>{if(this.retryBtn.disabled)return;this.retryBtn.disabled=!0,this.hide();let t=this.api.getState("source")?.src||this.lastSource;t&&this.api.emit("error:retry",{src:t}),setTimeout(()=>{this.retryBtn.disabled=!1},1e3)};this.handleDismiss=()=>{this.hide(),this.api.emit("error:dismiss",void 0)};this.api=e;let t=document.createElement("div");t.className="sp-error-overlay",t.setAttribute("role","alert"),t.setAttribute("aria-live","assertive");let n=document.createElement("div");n.className="sp-error-overlay__content";let r=document.createElement("div");r.className="sp-error-overlay__icon",r.innerHTML=M.error;let s=document.createElement("p");s.className="sp-error-overlay__message",s.textContent="Something went wrong.";let a=document.createElement("div");a.className="sp-error-overlay__actions",this.retryBtn=document.createElement("button"),this.retryBtn.className="sp-error-overlay__retry",this.retryBtn.setAttribute("type","button"),this.retryBtn.setAttribute("aria-label","Try again"),this.retryBtn.textContent="Try Again",this.retryBtn.addEventListener("click",this.handleRetry),this.dismissBtn=document.createElement("button"),this.dismissBtn.className="sp-error-overlay__dismiss",this.dismissBtn.setAttribute("type","button"),this.dismissBtn.setAttribute("aria-label","Go back"),this.dismissBtn.textContent="Go Back",this.dismissBtn.addEventListener("click",this.handleDismiss),a.appendChild(this.retryBtn),a.appendChild(this.dismissBtn),n.appendChild(r),n.appendChild(s),n.appendChild(a),t.appendChild(n),this.el=t}render(){return this.el}show(e){let t=os(e),n=this.el.querySelector(".sp-error-overlay__message");n&&(n.textContent=t);let r=this.api.getState("source");r?.src&&(this.lastSource=r.src),this.visible=!0,this.retryBtn.disabled=!1,this.el.classList.remove("sp-error-overlay--reconnecting"),this.el.classList.add("sp-error-overlay--visible")}showReconnecting(){let e=this.el.querySelector(".sp-error-overlay__message");e&&(e.textContent="Connection lost. Reconnecting...");let t=this.api.getState("source");t?.src&&(this.lastSource=t.src),this.visible=!0,this.retryBtn.disabled=!1,this.el.classList.add("sp-error-overlay--reconnecting"),this.el.classList.add("sp-error-overlay--visible")}hide(){this.visible=!1,this.el.classList.remove("sp-error-overlay--visible"),this.el.classList.remove("sp-error-overlay--reconnecting")}isVisible(){return this.visible}update(){let e=this.api.getState("playbackState");this.visible&&e!=="error"&&e!=="loading"&&this.api.getState("playing")&&this.hide()}destroy(){this.retryBtn.removeEventListener("click",this.handleRetry),this.dismissBtn.removeEventListener("click",this.handleDismiss),this.el.remove()}};var Ir=[{label:"White",value:"white"},{label:"Yellow",value:"yellow"},{label:"Green",value:"green"},{label:"Cyan",value:"cyan"},{label:"Blue",value:"blue"},{label:"Magenta",value:"magenta"},{label:"Red",value:"red"},{label:"Black",value:"black"}],Nr=[{panel:"caption-style:size",field:"fontSize",label:"Text size",options:[50,75,100,150,200].map(i=>({label:`${i}%`,value:i}))},{panel:"caption-style:color",field:"color",label:"Text color",options:Ir},{panel:"caption-style:bg-color",field:"backgroundColor",label:"Background color",options:Ir},{panel:"caption-style:bg-opacity",field:"backgroundOpacity",label:"Background opacity",options:[0,.25,.5,.75,1].map(i=>({label:`${i*100}%`,value:i}))},{panel:"caption-style:edge",field:"edgeStyle",label:"Edge style",options:[{label:"None",value:"none"},{label:"Drop shadow",value:"drop-shadow"},{label:"Raised",value:"raised"},{label:"Depressed",value:"depressed"},{label:"Outline",value:"outline"}]},{panel:"caption-style:font",field:"fontFamily",label:"Font",options:[{label:"Sans-serif",value:"sans-serif"},{label:"Serif",value:"serif"},{label:"Monospace",value:"monospace"}]}];function ls(i){return i==="caption-style"?"captions":i.startsWith("caption-style:")?"caption-style":"main"}var cs=90,us=60,ds=[{label:"0.5x",value:.5},{label:"0.75x",value:.75},{label:"Normal",value:1},{label:"1.25x",value:1.25},{label:"1.5x",value:1.5},{label:"2x",value:2}],Ut=class{constructor(e){this.isOpen=!1;this.currentPanel="main";this.lastQualitiesJson="";this.lastSpeedAvailable=!0;this.lastCaptionStyleJson="";this.withdrawnRate=null;this.speedLatch={source:void 0,shown:!1};this.api=e,this.el=w("div",{className:"sp-settings"}),this.btn=ne("sp-settings__btn","Settings",M.settings),this.btn.setAttribute("aria-haspopup","true"),this.btn.setAttribute("aria-expanded","false"),this.btn.addEventListener("click",t=>{t.stopPropagation(),this.toggle()}),this.panel=w("div",{className:"sp-settings-panel"}),this.panel.setAttribute("role","menu"),this.panel.addEventListener("click",t=>t.stopPropagation()),this.el.appendChild(this.btn),this.el.appendChild(this.panel),this.closeHandler=t=>{this.el.contains(t.target)||this.close(!1)},document.addEventListener("click",this.closeHandler),this.keyHandler=t=>{if(this.isOpen){if(t.key==="Escape"){t.preventDefault(),t.stopPropagation(),this.currentPanel!=="main"?this.showPanel(ls(this.currentPanel)):this.close();return}if(t.key==="ArrowDown"||t.key==="ArrowUp"){t.preventDefault(),t.stopPropagation(),this.navigateItems(t.key==="ArrowDown"?1:-1);return}t.key==="Tab"&&(t.preventDefault(),t.stopPropagation(),this.navigateItems(t.shiftKey?-1:1))}},document.addEventListener("keydown",this.keyHandler)}render(){return this.el}update(){let e=this.isSpeedAvailable();e?this.restoreRate():this.resetRate();let t=this.hasRows();this.el.style.display=t?"":"none",this.isOpen&&!t&&this.close(!1),e!==this.lastSpeedAvailable&&(this.lastSpeedAvailable=e,this.isOpen&&(this.currentPanel==="main"||this.currentPanel==="speed")&&this.showPanel("main"));let n=this.api.getState("qualities")||[],r=JSON.stringify(n.map(s=>s.id));r!==this.lastQualitiesJson&&(this.lastQualitiesJson=r,this.isOpen&&this.currentPanel==="quality"&&this.renderQualityPanel()),this.isOpen&&(this.currentPanel==="quality"?this.updateQualityActiveStates():this.currentPanel==="speed"?this.updateSpeedActiveStates():this.currentPanel==="captions"?this.updateCaptionsActiveStates():this.currentPanel==="audio"?this.updateAudioActiveStates():this.currentPanel.startsWith("caption-style")&&this.updateCaptionStylePanel())}updateCaptionStylePanel(){if((this.api.getState("textTracks")||[]).length===0||!this.getCaptionStyleApi()){this.showPanel("main");return}if(this.captionStyleJson()===this.lastCaptionStyleJson)return;let t=this.getFocusableItems().indexOf(document.activeElement);this.renderPanel(this.currentPanel),t!==-1&&this.getFocusableItems()[t]?.focus()}getCaptionStyleApi(){let e=this.api.getPlugin("captions");return!e||typeof e.getCaptionStyle!="function"||typeof e.getCaptionStyleOverrides!="function"||typeof e.setCaptionStyle!="function"||typeof e.resetCaptionStyle!="function"?null:e}captionStyleJson(){let e=this.getCaptionStyleApi();return e?JSON.stringify([e.getCaptionStyle(),e.getCaptionStyleOverrides()]):""}isSpeedAvailable(){let e=this.api.getState("source");this.speedLatch.source!==e&&(this.speedLatch={source:e,shown:!1},this.withdrawnRate=null);let t=this.api.getState("live"),n=this.api.getState("seekableRange"),r=n?n.end-n.start:0;return!n||r<us?this.speedLatch.shown=!1:t&&r>=cs&&(this.speedLatch.shown=!0),!t||this.speedLatch.shown}resetRate(){let e=this.api.container.querySelector("video"),t=e?e.playbackRate:this.api.getState("playbackRate")??1;t!==1&&(this.withdrawnRate={rate:t,src:this.api.getState("source")?.src},this.api.emit("playback:ratechange",{rate:1}),e&&(e.playbackRate=1))}restoreRate(){let e=this.withdrawnRate;if(!e||(this.withdrawnRate=null,e.src!==this.api.getState("source")?.src))return;this.api.emit("playback:ratechange",{rate:e.rate});let t=this.api.container.querySelector("video");t&&(t.playbackRate=e.rate)}hasRows(){return this.isSpeedAvailable()||(this.api.getState("qualities")||[]).length>0||(this.api.getState("textTracks")||[]).length>0||(this.api.getState("audioTracks")||[]).length>1}toggle(){this.isOpen?this.close():this.open()}open(){this.isOpen=!0,this.currentPanel="main",this.renderMainPanel(),this.panel.classList.add("sp-settings-panel--open"),this.btn.setAttribute("aria-expanded","true"),this.focusFirstItem()}close(e=!0){let t=this.isOpen;this.isOpen=!1,this.currentPanel="main",this.panel.classList.remove("sp-settings-panel--open"),this.btn.setAttribute("aria-expanded","false"),t&&e&&this.btn.focus()}showPanel(e){this.currentPanel=e,this.renderPanel(e),this.focusFirstItem()}renderPanel(e){switch(e){case"main":this.renderMainPanel();break;case"quality":this.renderQualityPanel();break;case"speed":this.renderSpeedPanel();break;case"captions":this.renderCaptionsPanel();break;case"audio":this.renderAudioPanel();break;case"caption-style":this.renderCaptionStylePanel();break;default:this.renderCaptionStyleOptionPanel(e);break}}renderMainPanel(){this.panel.innerHTML="",this.panel.className="sp-settings-panel sp-settings-panel--open sp-settings-panel--main";let e=this.api.getState("qualities")||[],t=this.api.getState("currentQuality"),n=this.api.getState("playbackRate")??1;if(e.length>0){let l=this.createMainRow("Quality",t?.label||"Auto",()=>this.showPanel("quality"));this.panel.appendChild(l)}if((this.api.getState("textTracks")||[]).length>0){let l=this.api.getState("currentTextTrack"),d=l?l.label:"Off",y=this.createMainRow("Captions",d,()=>this.showPanel("captions"));this.panel.appendChild(y)}if((this.api.getState("audioTracks")||[]).length>1){let l=this.api.getState("currentAudioTrack"),d=this.createMainRow("Audio",l?.label||"Default",()=>this.showPanel("audio"));this.panel.appendChild(d)}if(!this.isSpeedAvailable())return;let a=n===1?"Normal":`${n}x`,c=this.createMainRow("Speed",a,()=>this.showPanel("speed"));this.panel.appendChild(c)}createMainRow(e,t,n){let r=w("div",{className:"sp-settings-panel__row"});r.setAttribute("role","menuitem"),r.setAttribute("tabindex","0"),r.setAttribute("aria-haspopup","true");let s=w("span",{className:"sp-settings-panel__label"});s.textContent=e;let a=w("span",{className:"sp-settings-panel__value"});a.textContent=t;let c=w("span",{className:"sp-settings-panel__arrow"});return c.innerHTML=M.chevronDown,a.appendChild(c),r.appendChild(s),r.appendChild(a),r.addEventListener("click",l=>{l.preventDefault(),n()}),r.addEventListener("keydown",l=>{(l.key==="Enter"||l.key===" ")&&(l.preventDefault(),n())}),r}renderQualityPanel(){this.panel.innerHTML="",this.panel.className="sp-settings-panel sp-settings-panel--open sp-settings-panel--sub";let e=this.createSubHeader("Quality");this.panel.appendChild(e);let t=this.api.getState("qualities")||[],r=this.api.getState("currentQuality")?.id||"auto",s=this.createChoiceGroup("Quality"),a=this.createChoiceItem("Auto","auto",r==="auto");a.addEventListener("click",l=>{l.preventDefault(),this.selectQuality("auto")}),s.appendChild(a);let c=[...t].sort((l,d)=>d.height-l.height);for(let l of c){if(l.id==="auto")continue;let d=this.createChoiceItem(l.label,l.id,l.id===r);d.addEventListener("click",y=>{y.preventDefault(),this.selectQuality(l.id)}),s.appendChild(d)}this.panel.appendChild(s)}renderSpeedPanel(){this.panel.innerHTML="",this.panel.className="sp-settings-panel sp-settings-panel--open sp-settings-panel--sub";let e=this.createSubHeader("Speed");this.panel.appendChild(e);let t=this.api.getState("playbackRate")??1,n=this.createChoiceGroup("Speed");for(let r of ds){let s=Math.abs(t-r.value)<.01,a=this.createChoiceItem(r.label,String(r.value),s);a.addEventListener("click",c=>{c.preventDefault(),this.selectSpeed(r.value)}),n.appendChild(a)}this.panel.appendChild(n)}renderCaptionsPanel(){this.panel.innerHTML="",this.panel.className="sp-settings-panel sp-settings-panel--open sp-settings-panel--sub";let e=this.createSubHeader("Captions");this.panel.appendChild(e);let t=this.api.getState("textTracks")||[],r=this.api.getState("currentTextTrack")?.id??null,s=this.createChoiceGroup("Captions"),a=this.createChoiceItem("Off","off",r===null);a.setAttribute("data-settings-action","captions-off"),a.addEventListener("click",l=>{l.preventDefault(),this.selectCaption(null)}),s.appendChild(a);for(let l of t){let d=this.createChoiceItem(l.label,l.id,r!==null&&l.id===r);d.addEventListener("click",y=>{y.preventDefault(),this.selectCaption(l.id)}),s.appendChild(d)}this.panel.appendChild(s);let c=this.getCaptionStyleApi();if(c){let l=Object.keys(c.getCaptionStyleOverrides()).length>0,d=this.createMainRow("Style",l?"Custom":"Default",()=>this.showPanel("caption-style"));this.panel.appendChild(d)}}renderCaptionStylePanel(){this.panel.innerHTML="",this.panel.className="sp-settings-panel sp-settings-panel--open sp-settings-panel--sub",this.panel.appendChild(this.createSubHeader("Caption style","captions"));let e=this.getCaptionStyleApi();if(this.lastCaptionStyleJson=this.captionStyleJson(),!e)return;let t=e.getCaptionStyle();for(let r of Nr){let s=t[r.field],a=s===void 0?"Default":r.options.find(c=>c.value===s)?.label??String(s);this.panel.appendChild(this.createMainRow(r.label,a,()=>this.showPanel(r.panel)))}let n=this.createMenuItem("Reset","reset");n.addEventListener("click",r=>{r.preventDefault(),this.getCaptionStyleApi()?.resetCaptionStyle(),this.showPanel("caption-style")}),this.panel.appendChild(n)}renderCaptionStyleOptionPanel(e){this.panel.innerHTML="",this.panel.className="sp-settings-panel sp-settings-panel--open sp-settings-panel--sub";let t=Nr.find(c=>c.panel===e);if(!t)return;this.panel.appendChild(this.createSubHeader(t.label,"caption-style"));let n=this.getCaptionStyleApi();if(this.lastCaptionStyleJson=this.captionStyleJson(),!n)return;let r=n.getCaptionStyleOverrides()[t.field],s=this.createChoiceGroup(t.label),a=this.createChoiceItem("Default","default",r===void 0);a.addEventListener("click",c=>{c.preventDefault(),this.selectCaptionStyle(t.field,null)}),s.appendChild(a);for(let c of t.options){let l=this.createChoiceItem(c.label,String(c.value),c.value===r);l.addEventListener("click",d=>{d.preventDefault(),this.selectCaptionStyle(t.field,c.value)}),s.appendChild(l)}this.panel.appendChild(s)}selectCaptionStyle(e,t){this.getCaptionStyleApi()?.setCaptionStyle({[e]:t}),this.showPanel("caption-style")}renderAudioPanel(){this.panel.innerHTML="",this.panel.className="sp-settings-panel sp-settings-panel--open sp-settings-panel--sub";let e=this.createSubHeader("Audio");this.panel.appendChild(e);let t=this.api.getState("audioTracks")||[],r=this.api.getState("currentAudioTrack")?.id??null,s=this.createChoiceGroup("Audio");for(let a of t){let c=this.createChoiceItem(a.label,a.id,a.id===r);c.addEventListener("click",l=>{l.preventDefault(),this.selectAudioTrack(a.id)}),s.appendChild(c)}this.panel.appendChild(s)}selectAudioTrack(e){this.api.emit("track:audio",{trackId:e}),this.close()}updateAudioActiveStates(){let t=this.api.getState("currentAudioTrack")?.id??null;this.updateCheckedStates(n=>n===t)}selectCaption(e){this.api.emit("track:text",{trackId:e}),this.close()}updateCaptionsActiveStates(){let t=this.api.getState("currentTextTrack")?.id??null;this.updateCheckedStates((n,r)=>r.getAttribute("data-settings-action")==="captions-off"?t===null:t!==null&&n===t)}createSubHeader(e,t="main"){let n=w("div",{className:"sp-settings-panel__header"});n.setAttribute("role","menuitem"),n.setAttribute("tabindex","0");let r=w("span",{className:"sp-settings-panel__back"});r.innerHTML=M.chevronUp;let s=w("span",{className:"sp-settings-panel__header-label"});return s.textContent=e,n.appendChild(r),n.appendChild(s),n.addEventListener("click",a=>{a.preventDefault(),this.showPanel(t)}),n.addEventListener("keydown",a=>{(a.key==="Enter"||a.key===" ")&&(a.preventDefault(),this.showPanel(t))}),n}createChoiceGroup(e){let t=w("div");return t.setAttribute("role","group"),t.setAttribute("aria-label",e),t}createChoiceItem(e,t,n){let r=this.createMenuItem(e,t);return r.setAttribute("role","menuitemradio"),this.setChecked(r,n),r}setChecked(e,t){e.classList.toggle("sp-settings-panel__item--active",t),X(e,"aria-checked",String(t))}updateCheckedStates(e){this.panel.querySelectorAll('[role="menuitemradio"]').forEach(t=>{this.setChecked(t,e(t.getAttribute("data-id"),t))})}createMenuItem(e,t){let n=w("div",{className:"sp-settings-panel__item"});n.setAttribute("role","menuitem"),n.setAttribute("tabindex","0"),n.setAttribute("data-id",t);let r=w("span");r.textContent=e;let s=w("span",{className:"sp-settings-panel__check"});return s.innerHTML=M.checkmark,s.setAttribute("aria-hidden","true"),n.appendChild(r),n.appendChild(s),n.addEventListener("keydown",a=>{(a.key==="Enter"||a.key===" ")&&(a.preventDefault(),n.click())}),n}selectQuality(e){this.api.emit("quality:select",{quality:e,auto:e==="auto"}),this.close()}selectSpeed(e){if(!this.isSpeedAvailable())return;this.api.emit("playback:ratechange",{rate:e});let t=this.api.container.querySelector("video");t&&(t.playbackRate=e),this.close()}updateQualityActiveStates(){let t=this.api.getState("currentQuality")?.id||"auto";this.updateCheckedStates(n=>n===t)}updateSpeedActiveStates(){let e=this.api.getState("playbackRate")??1;this.updateCheckedStates(t=>Math.abs(e-parseFloat(t||"1"))<.01)}getFocusableItems(){return Array.from(this.panel.querySelectorAll('[role="menuitem"], [role="menuitemradio"]'))}focusFirstItem(){requestAnimationFrame(()=>{let e=this.getFocusableItems();e.length>0&&e[0].focus()})}navigateItems(e){let t=this.getFocusableItems();if(t.length===0)return;let n=document.activeElement,r=t.indexOf(n),s;r===-1?s=e===1?0:t.length-1:s=(r+e+t.length)%t.length,t[s].focus()}getPanel(){return this.currentPanel}isMenuOpen(){return this.isOpen}destroy(){document.removeEventListener("click",this.closeHandler),document.removeEventListener("keydown",this.keyHandler),this.el.remove()}};var ps=10,ht=class{constructor(e,t,n=ps){this.clickHandler=()=>{this.skip()};this.api=e,this.direction=t,this.seconds=n;let r=t==="backward"?M.replay10:M.forward10,s=t==="backward"?`Rewind ${n} seconds`:`Forward ${n} seconds`;this.el=ne(`sp-skip sp-skip--${t}`,s,r),this.el.addEventListener("click",this.clickHandler)}render(){return this.el}update(){let e=this.api.getState("live"),t=this.api.getState("duration")??0,n=this.api.getState("seekableRange");if(e&&!n){this.el.style.display="none";return}if(e&&n){this.el.style.display="";return}if(t===0){this.el.style.display="none";return}this.el.style.display=""}skip(){let e=Y(this.api.container);if(!e)return;let t=this.api.getState("live"),n=this.api.getState("seekableRange"),r;if(t&&n){if(this.direction==="forward"&&this.api.getState("liveEdge"))return;r=this.direction==="backward"?Math.max(n.start,e.currentTime-this.seconds):Math.min(n.end,e.currentTime+this.seconds)}else{let s=e.duration||0;if(!s||!isFinite(s))return;r=this.direction==="backward"?Math.max(0,e.currentTime-this.seconds):Math.min(s,e.currentTime+this.seconds)}e.currentTime=r,this.api.emit("playback:seeking",{time:r})}destroy(){this.el.removeEventListener("click",this.clickHandler),this.el.remove()}};function hn(i){let e=i.getState("textTracks")||[],t=i.getState("currentTextTrack");return e.length===0?!1:(t?i.emit("track:text",{trackId:null}):i.emit("track:text",{trackId:e[0].id}),!0)}var zt=class{constructor(e){this.clickHandler=()=>{this.toggle()};this.api=e,this.el=ne("sp-captions","Captions",M.captionsOff),this.el.addEventListener("click",this.clickHandler)}render(){return this.el}update(){let e=this.api.getState("textTracks")||[],t=this.api.getState("currentTextTrack");if(e.length===0){this.el.style.display="none";return}this.el.style.display="",t?(ie(this.el,M.captions),X(this.el,"aria-label",`Captions: ${t.label}`),this.el.classList.add("sp-captions--active")):(ie(this.el,M.captionsOff),X(this.el,"aria-label","Captions"),this.el.classList.remove("sp-captions--active"))}toggle(){hn(this.api)}destroy(){this.el.removeEventListener("click",this.clickHandler),this.el.remove()}};var Kt=class{constructor(e){this.el=ne("sp-kbd-help-btn","Keyboard shortcuts",M.keyboardHelp),this.el.addEventListener("click",()=>e())}render(){return this.el}update(){}destroy(){this.el.remove()}};var Un=[{keys:"Space / K",action:"Play / pause"},{keys:"Left / Right arrow",action:"Seek 5 seconds back / forward"},{keys:"Up / Down arrow",action:"Volume up / down"},{keys:"M",action:"Toggle mute"},{keys:"F",action:"Toggle fullscreen"},{keys:"C",action:"Toggle captions",note:"Needs caption tracks. Turns the current track off, or enables the first available one."},{keys:"0-9",action:"Seek to 0-90% of the video",note:"On a live stream with DVR, seeks to the same share of the seekable window; on live without DVR, digits do nothing."},{keys:"?",action:"Show this help"},{keys:"Home / End",action:"Jump to the start / end",note:"Only while the progress bar is focused - they are progress-slider shortcuts, not player-wide ones."}];var $t=class{constructor(e){this.opened=!1;this.invoker=null;this.api=e,this.el=w("div",{className:"sp-kbd-help",role:"dialog","aria-modal":"true","aria-label":"Keyboard shortcuts"}),this.panel=w("div",{className:"sp-kbd-help__panel"});let t=w("div",{className:"sp-kbd-help__header"}),n=w("span",{className:"sp-kbd-help__title"});n.textContent="Keyboard shortcuts",this.closeBtn=w("button",{className:"sp-kbd-help__close",type:"button","aria-label":"Close keyboard shortcuts"}),this.closeBtn.innerHTML=M.close,this.closeHandler=()=>this.close(),this.closeBtn.addEventListener("click",this.closeHandler),t.appendChild(n),t.appendChild(this.closeBtn),this.body=w("div",{className:"sp-kbd-help__body"}),this.renderEntries(),this.panel.appendChild(t),this.panel.appendChild(this.body),this.el.appendChild(this.panel),this.keyHandler=r=>{if(this.opened&&this.api.container.contains(document.activeElement)){if(r.key==="Escape"){r.preventDefault(),r.stopPropagation(),this.close();return}r.key==="Tab"&&(r.preventDefault(),r.stopPropagation(),this.trapTab(r.shiftKey))}}}renderEntries(){let e=w("div",{className:"sp-kbd-help__list"});for(let r of Un){let s=w("div",{className:"sp-kbd-help__row"}),a=w("span",{className:"sp-kbd-help__keys"});a.textContent=r.keys;let c=w("span",{className:"sp-kbd-help__action"});c.textContent=r.action,s.appendChild(a),s.appendChild(c),e.appendChild(s)}this.body.appendChild(e);let t=Un.filter(r=>r.note);if(t.length===0)return;let n=w("div",{className:"sp-kbd-help__notes"});for(let r of t){let s=w("p",{className:"sp-kbd-help__note"});s.textContent=`${r.keys}: ${r.note}`,n.appendChild(s)}this.body.appendChild(n)}open(e){if(this.opened)return!0;let t=document.activeElement;if(t instanceof HTMLElement){let n=t.closest('[role="dialog"], [aria-modal="true"]');if(n&&!this.el.contains(n)&&!n.contains(this.api.container))return!1}return this.opened=!0,this.invoker=e instanceof HTMLElement&&this.api.container.contains(e)?e:this.api.container,this.api.container.appendChild(this.el),document.addEventListener("keydown",this.keyHandler),this.closeBtn.focus(),!0}close(e=!0){if(!this.opened)return;this.opened=!1,document.removeEventListener("keydown",this.keyHandler),this.el.remove();let t=this.invoker;if(this.invoker=null,!e)return;let n=t?.isConnected?t:this.api.container;n.isConnected&&(n.focus(),document.activeElement!==n&&this.api.container.isConnected&&this.api.container.focus())}isOpen(){return this.opened}trapTab(e){let t=Array.from(this.el.querySelectorAll("button, [href], [tabindex]")).filter(s=>!(s instanceof HTMLButtonElement&&s.disabled));if(t.length===0)return;let n=t.indexOf(document.activeElement);(e?t[(n<=0?t.length:n)-1]:t[(n+1)%t.length]).focus()}destroy(){this.close(!1),this.closeBtn.removeEventListener("click",this.closeHandler)}};var hs='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/><line x1="2" y1="2" x2="22" y2="22" stroke="currentColor" stroke-width="2"/></svg>',qt=class{constructor(e){this.api=e,this.el=w("div",{className:"sp-bandwidth-indicator"}),this.el.innerHTML=hs,this.el.setAttribute("aria-label","Bandwidth is limiting video quality"),this.el.setAttribute("title","Bandwidth is limiting video quality"),this.el.style.display="none"}render(){return this.el}update(){let e=this.api.getState("bandwidth"),t=this.api.getState("qualities");if(!e||!t||t.length===0){this.el.style.display="none";return}let n=Math.max(...t.map(r=>r.bitrate));n>0&&e<n?this.el.style.display="":this.el.style.display="none"}destroy(){this.el.remove()}};var Wt=class{constructor(e){this.api=e;this.isOpen=!1;this.toggleHandler=()=>{this.isOpen?this.close():this.open()};this.el=w("div",{className:"sp-overflow"}),this.btn=ne("sp-overflow__btn","More controls",M.more),this.btn.setAttribute("aria-haspopup","true"),this.btn.setAttribute("aria-expanded","false"),this.btn.addEventListener("click",this.toggleHandler),this.panel=w("div",{className:"sp-overflow-tray",role:"group","aria-label":"More controls"}),this.el.appendChild(this.btn),this.el.appendChild(this.panel),this.el.style.display="none",this.closeHandler=t=>{this.el.contains(t.target)||this.close()},document.addEventListener("click",this.closeHandler),this.keyHandler=t=>{!this.isOpen||t.key!=="Escape"||(t.preventDefault(),t.stopPropagation(),this.close(),this.btn.focus())},document.addEventListener("keydown",this.keyHandler)}render(){return this.el}update(){}adopt(e){this.panel.appendChild(e),this.syncVisibility()}release(e){return e.parentNode===this.panel&&this.panel.removeChild(e),this.syncVisibility(),e}holds(e){return e.parentNode===this.panel}open(){this.isOpen||(this.isOpen=!0,this.panel.classList.add("sp-overflow-tray--open"),this.btn.setAttribute("aria-expanded","true"))}close(){this.isOpen&&(this.isOpen=!1,this.panel.classList.remove("sp-overflow-tray--open"),this.btn.setAttribute("aria-expanded","false"))}isMenuOpen(){return this.isOpen}syncVisibility(){let e=Array.from(this.panel.children).some(t=>t.style.display!=="none");this.el.style.display=e?"":"none",!e&&this.isOpen&&this.close()}refresh(){this.syncVisibility()}destroy(){document.removeEventListener("click",this.closeHandler),document.removeEventListener("keydown",this.keyHandler),this.btn.removeEventListener("click",this.toggleHandler),this.el.remove(),this.api.logger.debug("Overflow tray destroyed")}};var gs=new Map,fs=new Map,Or=new Set;function zn(i,e){if(e){let t=fs.get(e)?.get(i);if(t)return t}return gs.get(i)??null}function Fr(i){return Or.add(i),()=>{Or.delete(i)}}var Br=typeof __PKG_VERSION__<"u"?__PKG_VERSION__:"0.0.0-dev";var Kn=[32,32,32],Vr=4.5,ms=`
  aliceblue:f0f8ff antiquewhite:faebd7 aqua:00ffff aquamarine:7fffd4 azure:f0ffff
  beige:f5f5dc bisque:ffe4c4 black:000000 blanchedalmond:ffebcd blue:0000ff
  blueviolet:8a2be2 brown:a52a2a burlywood:deb887 cadetblue:5f9ea0
  chartreuse:7fff00 chocolate:d2691e coral:ff7f50 cornflowerblue:6495ed
  cornsilk:fff8dc crimson:dc143c cyan:00ffff darkblue:00008b darkcyan:008b8b
  darkgoldenrod:b8860b darkgray:a9a9a9 darkgreen:006400 darkgrey:a9a9a9
  darkkhaki:bdb76b darkmagenta:8b008b darkolivegreen:556b2f darkorange:ff8c00
  darkorchid:9932cc darkred:8b0000 darksalmon:e9967a darkseagreen:8fbc8f
  darkslateblue:483d8b darkslategray:2f4f4f darkslategrey:2f4f4f
  darkturquoise:00ced1 darkviolet:9400d3 deeppink:ff1493 deepskyblue:00bfff
  dimgray:696969 dimgrey:696969 dodgerblue:1e90ff firebrick:b22222
  floralwhite:fffaf0 forestgreen:228b22 fuchsia:ff00ff gainsboro:dcdcdc
  ghostwhite:f8f8ff gold:ffd700 goldenrod:daa520 gray:808080 green:008000
  greenyellow:adff2f grey:808080 honeydew:f0fff0 hotpink:ff69b4 indianred:cd5c5c
  indigo:4b0082 ivory:fffff0 khaki:f0e68c lavender:e6e6fa lavenderblush:fff0f5
  lawngreen:7cfc00 lemonchiffon:fffacd lightblue:add8e6 lightcoral:f08080
  lightcyan:e0ffff lightgoldenrodyellow:fafad2 lightgray:d3d3d3 lightgreen:90ee90
  lightgrey:d3d3d3 lightpink:ffb6c1 lightsalmon:ffa07a lightseagreen:20b2aa
  lightskyblue:87cefa lightslategray:778899 lightslategrey:778899
  lightsteelblue:b0c4de lightyellow:ffffe0 lime:00ff00 limegreen:32cd32
  linen:faf0e6 magenta:ff00ff maroon:800000 mediumaquamarine:66cdaa
  mediumblue:0000cd mediumorchid:ba55d3 mediumpurple:9370db mediumseagreen:3cb371
  mediumslateblue:7b68ee mediumspringgreen:00fa9a mediumturquoise:48d1cc
  mediumvioletred:c71585 midnightblue:191970 mintcream:f5fffa mistyrose:ffe4e1
  moccasin:ffe4b5 navajowhite:ffdead navy:000080 oldlace:fdf5e6 olive:808000
  olivedrab:6b8e23 orange:ffa500 orangered:ff4500 orchid:da70d6
  palegoldenrod:eee8aa palegreen:98fb98 paleturquoise:afeeee palevioletred:db7093
  papayawhip:ffefd5 peachpuff:ffdab9 peru:cd853f pink:ffc0cb plum:dda0dd
  powderblue:b0e0e6 purple:800080 rebeccapurple:663399 red:ff0000 rosybrown:bc8f8f
  royalblue:4169e1 saddlebrown:8b4513 salmon:fa8072 sandybrown:f4a460
  seagreen:2e8b57 seashell:fff5ee sienna:a0522d silver:c0c0c0 skyblue:87ceeb
  slateblue:6a5acd slategray:708090 slategrey:708090 snow:fffafa springgreen:00ff7f
  steelblue:4682b4 tan:d2b48c teal:008080 thistle:d8bfd8 tomato:ff6347
  turquoise:40e0d0 violet:ee82ee wheat:f5deb3 white:ffffff whitesmoke:f5f5f5
  yellow:ffff00 yellowgreen:9acd32`,Ur;function vs(i){return Ur??(Ur=new Map(ms.trim().split(/\s+/).map(e=>e.split(":")))),Ur.get(i)}var ys=/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?%?$/;function zr(i,e){if(!ys.test(i))return null;let t=i.endsWith("%")?parseFloat(i)/100*e:parseFloat(i);return Math.min(e,Math.max(0,t))}function Kr(i){let e=/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(i)?.[1];if(!e)return null;let t=e.length<=4?e.split("").map(r=>r+r).join(""):e,n=t.length===8?parseInt(t.slice(6,8),16)/255:1;return[[parseInt(t.slice(0,2),16),parseInt(t.slice(2,4),16),parseInt(t.slice(4,6),16)],n]}function bs(i){let e=/^rgba?\(([^()]*)\)$/.exec(i)?.[1]?.trim();if(!e)return null;let t,n;if(e.includes(","))t=e.split(",").map(a=>a.trim()),t.length===4&&(n=t.pop());else{let[a="",c,...l]=e.split("/").map(d=>d.trim());if(l.length||c==="")return null;t=a.split(/\s+/),n=c}if(t.length!==3)return null;let r=t.map(a=>zr(a,255)),s=n===void 0?1:zr(n,1);return r.some(a=>a===null)||s===null?null:[r.map(a=>Math.round(a)),s]}function Es(i,e){let t=i.trim().toLowerCase(),n=vs(t),r=n?Kr(`#${n}`):Kr(t)??bs(t);if(!r)return null;let[s,a]=r;return a<=0?null:a>=1?s:s.map((c,l)=>Math.round(c*a+e[l]*(1-a)))}function gn([i,e,t]){let[n,r,s]=[i,e,t].map(a=>{let c=a/255;return c<=.03928?c/12.92:Math.pow((c+.055)/1.055,2.4)});return .2126*n+.7152*r+.0722*s}function $r(i,e){let t=Math.max(gn(i),gn(e)),n=Math.min(gn(i),gn(e));return(t+.05)/(n+.05)}function ws(i,e){return i.map(t=>Math.round(t+(255-t)*e))}function qr(i){return`#${i.map(e=>e.toString(16).padStart(2,"0")).join("")}`}function $n(i){let e=Es(i,Kn);if(!e)return i;if($r(e,Kn)>=Vr)return qr(e);for(let t=.04;t<=1;t+=.04){let n=ws(e,t);if($r(n,Kn)>=Vr)return qr(n)}return"#ffffff"}var Ss=["play","skip-backward","skip-forward","volume","time","live-indicator","bandwidth-indicator","spacer","settings","captions","chromecast","airplay","pip","fullscreen"],ks="sp-ui-styles",Ls=3e3,Ts=new Set([" ","Enter"]),xs=new Set(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End","PageUp","PageDown"]),Ps=48,Wr=64,Ms=44,Gr=24,Qr=4,Cs=100,_s=16,As=56,Rs=120,jr=1500;function Yr(i={}){let e,t=null,n=null,r=null,s=null,a=null,c=null,l=null,d=[],y=null,C=null,E=null,L=null,x=null,V=null,U=null,oe=!0,k=null,z=null,J=[],K=null,$=null,g=null,B=null,W=null,H=Gr,se=Qr,le=Wr,P=null,_=!0,D=!1,G=!1,re=new Set,ve=null,pe=i.controls||Ss,ye=i.hideDelay??Ls,be=i.bigPlayButton!==!1,ke=i.keyboard!==!1,he=i.responsive!==!1;he&&On(pe,i.priority);let Te=()=>{for(let f of d){let F=f;typeof F.close=="function"&&F.close(!1)}let h=document.activeElement instanceof HTMLElement?document.activeElement:null;return $?.open(h)??!1},De=h=>{switch(h){case"play":return new Ct(e);case"skip-backward":return new ht(e,"backward");case"skip-forward":return new ht(e,"forward");case"volume":return new Dt(e);case"progress":return null;case"time":return new Ht(e);case"live-indicator":return new It(e);case"bandwidth-indicator":return new qt(e);case"quality":return new Nt(e);case"settings":return new Ut(e);case"captions":return new zt(e);case"chromecast":return new pt(e,"chromecast");case"airplay":return new pt(e,"airplay");case"pip":return new Ot(e);case"fullscreen":return new Ft(e);case"spacer":return new Bt;case"keyboard-help":return ke?new Kt(Te):null;default:{let f=zn(h,e.container);if(f)try{return f(e)}catch(F){return e.logger.error(`Control factory for "${h}" threw`,{error:F}),null}return re.add(h),e.logger.debug(`No control registered for slot "${h}" yet`),null}}},xe=()=>{ve=null;for(let h of re)e.logger.warn(`Control slot "${h}" has no registered control after ${jr}ms - is the plugin installed?`);re.clear()},Ze=()=>{if(!t)return;re.clear();let h=new Map(dn(pe,i.priority).map(f=>[f.id,f]));for(let f of pe){let F=De(f);if(!F)continue;d.push(F);let I=F.render();t.appendChild(I);let T=h.get(f),N={slot:f,control:F,el:I,rank:T?.rank??"never",exit:T?.exit??"overflow",width:-1};J.push(N),f==="time"&&(K=N)}he&&(z=new Wt(e),d.push(z),t.appendChild(z.render()),et())},et=()=>{if(!t||!z)return;let h=z.render(),f=J.find(I=>I.slot==="fullscreen"),F=f&&f.el.parentNode===t?f.el:null;if(F){h.nextSibling!==F&&t.insertBefore(h,F);return}t.lastChild!==h&&t.appendChild(h)},gt=()=>{let h="";for(let f of J)h+=f.el.style.display==="none"?"0":"1";return`${h}:${K?.el.textContent?.length??0}`},Re=h=>{if(!t||!z)return;let f=new Set(h.overflow),F=new Set(h.hidden);for(let I of J)if(I.slot!=="spacer"){if(F.has(I.slot)){z.holds(I.el)&&Ie(I),I.el.classList.add("sp-control--collapsed");continue}I.el.classList.remove("sp-control--collapsed"),f.has(I.slot)?z.holds(I.el)||z.adopt(I.el):z.holds(I.el)&&Ie(I)}z.refresh(),et()},Ie=h=>{if(!t||!z)return;let f=z.release(h.el),F=z.render(),I=F.parentNode===t?F:null;for(let T=J.indexOf(h)+1;T<J.length;T++)if(J[T].el.parentNode===t){I=J[T].el;break}t.insertBefore(f,I)},Ne=h=>{if(h.slot!=="volume")return 0;let f=h.el.querySelector(".sp-volume__slider-wrap");return f?f.getBoundingClientRect().width:0},Pe=h=>h.slot==="volume"?le:0,Oe=h=>{let f=getComputedStyle(h),F=parseFloat(f.paddingLeft),I=parseFloat(f.paddingRight),T=parseFloat(f.columnGap||f.gap),N=parseFloat(f.getPropertyValue("--sp-volume-slider-width"));H=Number.isFinite(F)&&Number.isFinite(I)?F+I:Gr,se=Number.isFinite(T)?T:Qr,le=Number.isFinite(N)?N:Wr},qe=()=>{if(!he||!t||!z||t.clientWidth===0)return;Oe(t);let h=J.filter(N=>N.slot==="spacer"&&N.el.style.display!=="none").length,f=t.clientWidth-H-h*se,F=[];for(let N of J){if(N.slot==="spacer")continue;let fe=N.el.style.display!=="none";fe&&N.el.parentNode===t&&!N.el.classList.contains("sp-control--collapsed")?N.width=N.el.getBoundingClientRect().width-Ne(N):N.width<0&&(N.width=Ps),F.push({id:N.slot,rank:N.rank,exit:N.exit,width:N.width+Pe(N),visible:fe})}let I=z.render(),T=I.style.display==="none"?0:I.getBoundingClientRect().width;Re(Fn(F,f,se,T||Ms)),P=gt(),_=!1},Gt=()=>{he&&(!_&&gt()===P||qe())},He=h=>{let f=t?.offsetHeight||As;e?.container?.style.setProperty("--sp-menu-max-height",`${Math.max(Rs,Math.round(h)-f-_s)}px`)},tt=()=>{t&&(d.forEach(h=>h.destroy()),d=[],J=[],K=null,z=null,Mt(t),P=null,_=!0,Ze(),Ue())},nt=()=>{G&&(G=!1,tt())},rt=()=>{G||(G=!0,queueMicrotask(nt))},Ue=()=>{d.forEach(N=>N.update()),r?.update();let h=e?.getState("waiting"),f=e?.getState("seeking"),I=e?.getState("playbackState")==="loading",T=h||f&&!e?.getState("paused")||I;s?.classList.toggle("sp-buffering--visible",!!T),a?.update(),c?.update(),Gt()},ce=()=>{k===null&&(k=requestAnimationFrame(()=>{k=null,Ue()}))},We=()=>r?.isTimelineEditing()?!0:d.some(h=>{let f=h;return typeof f.isMenuOpen=="function"&&f.isMenuOpen()}),ge=()=>{if(oe){Ee();return}oe=!0,t?.classList.add("sp-controls--visible"),t?.classList.remove("sp-controls--hidden"),n?.classList.add("sp-gradient--visible"),r?.show(),e?.setState("controlsVisible",!0),Ee()},ze=()=>{if(!e?.getState("paused")){if(We()){Ee();return}oe=!1,t?.classList.remove("sp-controls--visible"),t?.classList.add("sp-controls--hidden"),n?.classList.remove("sp-gradient--visible"),r?.hide(),e?.setState("controlsVisible",!1)}},Ee=()=>{y&&clearTimeout(y),y=setTimeout(ze,ye)},Qt=null,Fe=h=>{Qt=h.pointerType},Me=h=>{Qt==="touch"&&!jt(h)&&e?.getPlugin("gestures")?.ownsTapInteraction()||ge()},jt=h=>{let f=h?.target;return f instanceof Node?!!t?.contains(f)||!!r?.render().contains(f):!1},Yt=()=>{ze()},ft=h=>h.key.length===1&&h.key>="0"&&h.key<="9"&&!h.shiftKey&&!(typeof h.getModifierState=="function"&&h.getModifierState("AltGraph")),mt=(h,f)=>{let F=e.getState("live"),I=e.getState("seekableRange");if(F){if(!I)return null;let{start:Le,end:st}=I;return!Number.isFinite(Le)||!Number.isFinite(st)||st<=Le?null:Math.min(st,Math.max(Le,Le+h/10*(st-Le)))}let T=Number(e.getState("duration")),N=f.duration,fe=Number.isFinite(T)&&T>0?T:Number.isFinite(N)&&N>0?N:null;return fe===null?null:Math.min(fe,Math.max(0,h/10*fe))},it=h=>{if(!e.container.contains(document.activeElement)||h.defaultPrevented||h.metaKey||h.ctrlKey||h.altKey)return;let f=document.activeElement;if(f instanceof HTMLInputElement||f instanceof HTMLTextAreaElement||f instanceof HTMLSelectElement||f?.isContentEditable)return;let F=f?.getAttribute("role");if((f instanceof HTMLButtonElement||F==="button"||F==="menuitem")&&Ts.has(h.key)||F==="slider"&&xs.has(h.key)||$?.isOpen())return;if(h.key==="?"){Te()&&h.preventDefault();return}if(h.key==="c"||h.key==="C"){hn(e)&&h.preventDefault();return}let T=e.container.querySelector("video");if(!T)return;if(ft(h)){let Le=mt(Number(h.key),T);if(Le===null)return;h.preventDefault(),T.currentTime=Le,e.emit("playback:seeking",{time:T.currentTime}),ge();return}let N=e.getState("live"),fe=e.getState("seekableRange");switch(h.key){case" ":case"k":h.preventDefault(),T.paused?T.play().catch(()=>{}):T.pause();break;case"m":h.preventDefault(),T.muted=!T.muted;break;case"f":h.preventDefault(),Qe(e.container)?Ye(e.container).catch(()=>{}):je(e.container).catch(()=>{});break;case"ArrowLeft":h.preventDefault(),N&&fe?T.currentTime=Math.max(fe.start,T.currentTime-5):T.currentTime=Math.max(0,T.currentTime-5),e.emit("playback:seeking",{time:T.currentTime}),ge();break;case"ArrowRight":h.preventDefault(),N&&fe?T.currentTime=Math.min(fe.end,T.currentTime+5):T.currentTime=Math.min(T.duration||0,T.currentTime+5),e.emit("playback:seeking",{time:T.currentTime}),ge();break;case"ArrowUp":h.preventDefault(),T.volume=Math.min(1,T.volume+.1),ge();break;case"ArrowDown":h.preventDefault(),T.volume=Math.max(0,T.volume-.1),ge();break}};return{id:"ui-controls",name:"UI Controls",type:"ui",version:Br,async init(h){e=h,l=Cn(ks,Bn),i.theme&&this.setTheme(i.theme);let f=e.container;if(!f){e.logger.error("UI plugin: container not found");return}getComputedStyle(f).position==="static"&&(f.style.position="relative"),f.classList.contains("sp-container")||(f.classList.add("sp-container"),D=!0);let I=e.getState("playing");n=document.createElement("div"),n.className=I?"sp-gradient":"sp-gradient sp-gradient--visible",f.appendChild(n),s=document.createElement("div"),s.className="sp-buffering",s.innerHTML=M.spinner,s.setAttribute("aria-hidden","true"),f.appendChild(s),a=new Vt(e),f.appendChild(a.render()),L=e.on("error",T=>{if(T?.fatal){let N=e.getState("error")||T;a?.show(N),ce()}}),x=e.on("error:reconnecting",()=>{a?.showReconnecting(),ce()}),V=e.on("error:recovered",()=>{a?.hide(),ce()}),U=e.on("media:loaded",()=>{a?.hide(),ce()}),be&&(c=new _t(e,()=>a?.isVisible()??!1),f.appendChild(c.render())),$=new $t(e),r=new Rt(e,{onEditingChange:T=>{T?ge():Ee()}}),f.appendChild(r.render()),I||r.show(),t=document.createElement("div"),t.className=I?"sp-controls sp-controls--hidden":"sp-controls sp-controls--visible",t.setAttribute("role","toolbar"),t.setAttribute("aria-label","Video controls"),Ze(),re.size>0&&(ve=setTimeout(xe,jr)),f.appendChild(t),he&&typeof ResizeObserver=="function"?(g=new ResizeObserver(T=>{He(T[0]?.contentRect.height??f.clientHeight),_=!0,ce()}),g.observe(f)):he&&typeof window<"u"&&(W=()=>{B&&clearTimeout(B),B=setTimeout(()=>{B=null,He(f.clientHeight),_=!0,ce()},Cs)},window.addEventListener("resize",W)),E=Fr((T,N)=>{pe.includes(T)&&(N&&N!==e.container||(e.logger.debug(`Control "${T}" registered after init, queuing a control bar rebuild`),rt()))}),f.addEventListener("pointerdown",Fe,{passive:!0}),f.addEventListener("pointermove",Fe,{passive:!0}),f.addEventListener("mousemove",Me),f.addEventListener("mouseenter",Me),f.addEventListener("mouseleave",Yt),f.addEventListener("touchstart",Me,{passive:!0}),f.addEventListener("click",Me),ke&&document.addEventListener("keydown",it),C=e.subscribeToState(ce),Ue(),f.hasAttribute("tabindex")||f.setAttribute("tabindex","0"),oe=!I,e.setState("controlsVisible",oe),I&&Ee(),e.logger.debug("UI controls plugin initialized")},async destroy(){y&&(clearTimeout(y),y=null),k!==null&&(cancelAnimationFrame(k),k=null),g?.disconnect(),g=null,W&&(window.removeEventListener("resize",W),W=null),B&&(clearTimeout(B),B=null),e?.container?.style.removeProperty("--sp-menu-max-height"),C?.(),C=null,$?.destroy(),$=null,L?.(),L=null,x?.(),x=null,V?.(),V=null,U?.(),U=null,e?.container&&(e.container.removeEventListener("pointerdown",Fe),e.container.removeEventListener("pointermove",Fe),e.container.removeEventListener("mousemove",Me),e.container.removeEventListener("mouseenter",Me),e.container.removeEventListener("mouseleave",Yt),e.container.removeEventListener("touchstart",Me),e.container.removeEventListener("click",Me)),ke&&document.removeEventListener("keydown",it),E?.(),E=null,G=!1,ve&&(clearTimeout(ve),ve=null),re.clear(),d.forEach(h=>h.destroy()),d=[],J=[],K=null,z=null,r?.destroy(),r=null,a?.destroy(),a=null,c?.destroy(),c=null,t?.remove(),t=null,n?.remove(),n=null,s?.remove(),s=null,l?.(),l=null,D&&(e?.container?.classList.remove("sp-container"),D=!1),e?.logger.debug("UI controls plugin destroyed")},show(){ge()},hide(){oe=!1,t?.classList.remove("sp-controls--visible"),t?.classList.add("sp-controls--hidden"),n?.classList.remove("sp-gradient--visible"),r?.hide(),e?.setState("controlsVisible",!1)},setTheme(h){let f=e?.container||document.documentElement;h.primaryColor&&f.style.setProperty("--sp-color",h.primaryColor),h.accentColor&&f.style.setProperty("--sp-accent",h.accentColor),h.accentTextColor&&f.style.setProperty("--sp-accent-text",h.accentTextColor),h.backgroundColor&&f.style.setProperty("--sp-bg",h.backgroundColor),h.controlBarHeight&&f.style.setProperty("--sp-control-height",`${h.controlBarHeight}px`),h.iconSize&&f.style.setProperty("--sp-icon-size",`${h.iconSize}px`)},getControlBar(){return t}}}async function Pc(i,e){let t=e.accentColor??"#e50914",n=await Pn({container:i,src:e.src,poster:e.poster,plugins:[Mr(),Ar(),Yr({theme:{accentColor:t,accentTextColor:$n(t)}})]});if(n.getState().error)throw await n.destroy(),new Error("The sample failed to load");return{async play(){let r=i.querySelector("video");if(!r)throw new Error("The player has no media element");await r.play()},onFirstPlaying(r){if(n.playing){r();return}let s=n.subscribeToState(a=>{a.key==="playing"&&a.value===!0&&(s(),r())})},destroy(){return n.destroy()}}}export{Pc as mountHomePlayer};
