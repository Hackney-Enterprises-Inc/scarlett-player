import{a as bi}from"./chunk-VC46IEJQ.js";var _n=typeof __PKG_VERSION__<"u"?__PKG_VERSION__:"0.0.0-dev";var mt=null;var mr=new WeakMap;function un(i,e){let t=mr.get(i);t||(t=new Set,mr.set(i,t)),t.add(e)}var Mt=class{constructor(e){this.subscribers=new Set;this.value=e}get(){if(mt){let e=mt;this.subscribers.add(e),un(e,()=>this.subscribers.delete(e))}return this.value}set(e){Object.is(this.value,e)||(this.value=e,this.notify())}update(e){this.set(e(this.value))}subscribe(e){return this.subscribers.add(e),()=>this.subscribers.delete(e)}notify(){Array.from(this.subscribers).forEach(e=>{try{e()}catch(t){console.error("[Scarlett Player] Error in signal subscriber:",t)}})}destroy(){this.subscribers.clear()}getSubscriberCount(){return this.subscribers.size}};function cn(i){return new Mt(i)}var vt={playbackState:"idle",playing:!1,paused:!0,ended:!1,buffering:!1,waiting:!1,seeking:!1,currentTime:0,duration:NaN,buffered:null,bufferedAmount:0,mediaType:"unknown",source:null,title:"",poster:"",volume:1,muted:!1,playbackRate:1,fullscreen:!1,pip:!1,controlsVisible:!0,qualities:[],currentQuality:null,audioTracks:[],currentAudioTrack:null,textTracks:[],currentTextTrack:null,live:!1,liveEdge:!0,seekableRange:null,liveLatency:0,lowLatencyMode:!1,chapters:[],currentChapter:null,error:null,bandwidth:0,autoplay:!1,loop:!1,airplayAvailable:!1,airplayActive:!1,chromecastAvailable:!1,chromecastActive:!1,thumbnails:null,interacting:!1,hovering:!1,focused:!1},Ct=class{constructor(e){this.signals=new Map;this.changeSubscribers=new Set;this.definedDefaults=new Map;this.lastValues=new Map;this.destroyed=!1;this.initializeSignals(e)}initializeSignals(e){let t={...vt,...e};for(let[n,r]of Object.entries(t))this.createSignal(n,r)}createSignal(e,t){let n=cn(t);this.lastValues.set(e,t),n.subscribe(()=>{this.notifyChangeSubscribers(e)}),this.signals.set(e,n)}define(e,t){if(this.signals.has(e)){let n=this.definedDefaults.has(e),r=e in vt,s=n?this.definedDefaults.get(e):vt[e];(n||r)&&!Object.is(s,t)&&console.warn(`[StateManager] State key "${String(e)}" is already defined with a different default. Keeping:`,s,"ignoring:",t);return}this.definedDefaults.set(e,t),this.createSignal(e,t)}get(e){if(this.destroyed)throw new Error(`[StateManager] Manager is destroyed (reading '${e}')`);let t=this.signals.get(e);if(!t)throw new Error(`[StateManager] Unknown state key: ${e}`);return t}getValue(e){return this.get(e).get()}set(e,t){this.get(e).set(t)}update(e){for(let[t,n]of Object.entries(e)){let r=t;this.signals.has(r)&&this.set(r,n)}}subscribeToKey(e,t){let n=this.get(e);return n.subscribe(()=>{t(n.get())})}subscribe(e){return this.changeSubscribers.add(e),()=>this.changeSubscribers.delete(e)}notifyChangeSubscribers(e){let n=this.get(e).get(),r=this.lastValues.get(e);this.lastValues.set(e,n);let s={key:e,value:n,previousValue:r};Array.from(this.changeSubscribers).forEach(a=>{try{a(s)}catch(c){console.error("[StateManager] Error in change subscriber:",c)}})}reset(){this.update({...vt,...Object.fromEntries(this.definedDefaults)})}resetKey(e){let t=e in vt?vt[e]:this.definedDefaults.get(e);this.set(e,t)}snapshot(){let e={};for(let[t,n]of this.signals)e[t]=n.get();return Object.freeze(e)}getSubscriberCount(e){return this.signals.get(e)?.getSubscriberCount()??0}destroy(){this.signals.forEach(e=>e.destroy()),this.signals.clear(),this.changeSubscribers.clear(),this.lastValues.clear(),this.destroyed=!0}};var Ti={maxListeners:100,async:!1,interceptors:!0},_t=class{constructor(e){this.listeners=new Map;this.onceListeners=new Map;this.interceptors=new Map;this.options={...Ti,...e}}on(e,t){return this.listeners.has(e)||this.listeners.set(e,new Set),this.listeners.get(e).add(t),this.checkMaxListeners(e),()=>this.off(e,t)}once(e,t){this.onceListeners.has(e)||this.onceListeners.set(e,new Set);let n=this.onceListeners.get(e);return n.add(t),this.listeners.has(e)||this.listeners.set(e,new Set),()=>{n.delete(t)}}off(e,t){let n=this.listeners.get(e);n&&(n.delete(t),n.size===0&&this.listeners.delete(e));let r=this.onceListeners.get(e);r&&(r.delete(t),r.size===0&&this.onceListeners.delete(e))}emit(e,t){let n=this.runInterceptors(e,t);if(n===null)return;let r=this.listeners.get(e);r&&Array.from(r).forEach(c=>{this.safeCallHandler(c,n)});let s=this.onceListeners.get(e);s&&(Array.from(s).forEach(c=>{s.delete(c),this.safeCallHandler(c,n)}),s.size===0&&this.onceListeners.delete(e))}async emitAsync(e,t){let n=await this.runInterceptorsAsync(e,t);if(n===null)return;let r=this.listeners.get(e);if(r){let a=Array.from(r).map(c=>this.safeCallHandlerAsync(c,n));await Promise.all(a)}let s=this.onceListeners.get(e);if(s){let c=Array.from(s).map(l=>(s.delete(l),this.safeCallHandlerAsync(l,n)));await Promise.all(c),s.size===0&&this.onceListeners.delete(e)}}intercept(e,t){if(!this.options.interceptors)return()=>{};this.interceptors.has(e)||this.interceptors.set(e,new Set);let n=this.interceptors.get(e);return n.add(t),()=>{n.delete(t),n.size===0&&this.interceptors.delete(e)}}removeAllListeners(e){e?(this.listeners.delete(e),this.onceListeners.delete(e)):(this.listeners.clear(),this.onceListeners.clear())}listenerCount(e){let t=this.listeners.get(e)?.size??0,n=this.onceListeners.get(e)?.size??0;return t+n}destroy(){this.listeners.clear(),this.onceListeners.clear(),this.interceptors.clear()}runInterceptors(e,t){if(!this.options.interceptors)return t;let n=this.interceptors.get(e);if(!n||n.size===0)return t;let r=t;for(let s of n)try{if(r=s(r),r===null)return null}catch(a){console.error("[EventBus] Error in interceptor:",a)}return r}async runInterceptorsAsync(e,t){if(!this.options.interceptors)return t;let n=this.interceptors.get(e);if(!n||n.size===0)return t;let r=t;for(let s of n)try{let a=s(r);if(r=a instanceof Promise?await a:a,r===null)return null}catch(a){console.error("[EventBus] Error in interceptor:",a)}return r}safeCallHandler(e,t){try{e(t)}catch(n){console.error("[EventBus] Error in event handler:",n)}}async safeCallHandlerAsync(e,t){try{let n=e(t);n instanceof Promise&&await n}catch(n){console.error("[EventBus] Error in event handler:",n)}}checkMaxListeners(e){let t=this.listenerCount(e);t>this.options.maxListeners&&console.warn(`[EventBus] Max listeners (${this.options.maxListeners}) exceeded for event: ${e}. Current count: ${t}. This may indicate a memory leak.`)}};var br=["debug","info","warn","error"],xi=i=>{let t=`${i.scope?`[${i.scope}]`:"[ScarlettPlayer]"} ${i.message}`,n=i.metadata??"";switch(i.level){case"debug":console.debug(t,n);break;case"info":console.info(t,n);break;case"warn":console.warn(t,n);break;case"error":console.error(t,n);break}},At=class i{constructor(e){this.level=e?.level??"warn",this.scope=e?.scope,this.enabled=e?.enabled??!0,this.handlers=e?.handlers??[xi]}child(e){return new i({level:this.level,scope:this.scope?`${this.scope}:${e}`:e,enabled:this.enabled,handlers:this.handlers})}debug(e,t){this.log("debug",e,t)}info(e,t){this.log("info",e,t)}warn(e,t){this.log("warn",e,t)}error(e,t){this.log("error",e,t)}setLevel(e){this.level=e}setEnabled(e){this.enabled=e}addHandler(e){this.handlers.push(e)}removeHandler(e){let t=this.handlers.indexOf(e);t!==-1&&this.handlers.splice(t,1)}log(e,t,n){if(!this.enabled||!this.shouldLog(e))return;let r={level:e,message:t,timestamp:Date.now(),scope:this.scope,metadata:n};for(let s of this.handlers)try{s(r)}catch(a){console.error("[Logger] Handler error:",a)}}shouldLog(e){return br.indexOf(e)>=br.indexOf(this.level)}};var tt=(w=>(w.SOURCE_NOT_SUPPORTED="SOURCE_NOT_SUPPORTED",w.SOURCE_LOAD_FAILED="SOURCE_LOAD_FAILED",w.PROVIDER_NOT_FOUND="PROVIDER_NOT_FOUND",w.PROVIDER_SETUP_FAILED="PROVIDER_SETUP_FAILED",w.PLUGIN_SETUP_FAILED="PLUGIN_SETUP_FAILED",w.PLUGIN_NOT_FOUND="PLUGIN_NOT_FOUND",w.PLAYBACK_FAILED="PLAYBACK_FAILED",w.MEDIA_DECODE_ERROR="MEDIA_DECODE_ERROR",w.MEDIA_NETWORK_ERROR="MEDIA_NETWORK_ERROR",w.MEDIA_APPEND_ERROR="MEDIA_APPEND_ERROR",w.MEDIA_BUFFER_FULL="MEDIA_BUFFER_FULL",w.PLAYLIST_INVALID="PLAYLIST_INVALID",w.UNKNOWN_ERROR="UNKNOWN_ERROR",w))(tt||{}),Rt=class{constructor(e,t,n){this.errors=[];this.eventBus=e,this.logger=t,this.maxHistory=n?.maxHistory??10}handle(e,t){let n=this.normalizeError(e,t);return this.addToHistory(n),this.logError(n),this.eventBus.emit("error",n),n}record(e,t){let n=this.normalizeError(e,t);return this.addToHistory(n),this.logError(n),n}throw(e,t,n){let r={code:e,message:t,fatal:n?.fatal??this.isFatalCode(e),timestamp:Date.now(),context:n?.context,originalError:n?.originalError};return this.handle(r,n?.context)}getHistory(){return[...this.errors]}getLastError(){return this.errors[this.errors.length-1]??null}clearHistory(){this.errors=[]}hasFatalError(){return this.errors.some(e=>e.fatal)}normalizeError(e,t){return this.isPlayerError(e)?{...e,context:{...e.context,...t}}:{code:this.getErrorCode(e),message:e.message,fatal:this.isFatal(e,t),timestamp:Date.now(),context:t,originalError:e}}getErrorCode(e){let t=e.message.toLowerCase();return t.includes("quota")?"MEDIA_BUFFER_FULL":t.includes("append")||t.includes("sourcebuffer")||t.includes("arraybuffer")?"MEDIA_APPEND_ERROR":t.includes("network")?"MEDIA_NETWORK_ERROR":t.includes("decode")?"MEDIA_DECODE_ERROR":t.includes("source")?"SOURCE_LOAD_FAILED":t.includes("plugin")?"PLUGIN_SETUP_FAILED":t.includes("provider")?"PROVIDER_SETUP_FAILED":"UNKNOWN_ERROR"}isFatal(e,t){return t?.operation==="load"?!0:this.isFatalCode(this.getErrorCode(e))}isFatalCode(e){return["SOURCE_NOT_SUPPORTED","PROVIDER_NOT_FOUND","MEDIA_DECODE_ERROR"].includes(e)}isPlayerError(e){return typeof e=="object"&&e!==null&&"code"in e&&"message"in e&&"fatal"in e&&"timestamp"in e}addToHistory(e){this.errors.push(e),this.errors.length>this.maxHistory&&this.errors.shift()}logError(e){let t=`[${e.code}] ${e.message}`;e.fatal?this.logger.error(t,{code:e.code,context:e.context}):this.logger.warn(t,{code:e.code,context:e.context})}};var Ht=class{constructor(e,t){this.detachedContainer=null;this.revoked=!1;this.cleanupFns=[];this.pluginId=e,this.stateManager=t.stateManager,this.eventBus=t.eventBus,this.playerContainer=t.container,this.getPluginFn=t.getPlugin,this.getProviderDiagnosticsFn=t.getProviderDiagnostics,this.logger={debug:(n,r)=>t.logger.debug(`[${e}] ${n}`,r),info:(n,r)=>t.logger.info(`[${e}] ${n}`,r),warn:(n,r)=>t.logger.warn(`[${e}] ${n}`,r),error:(n,r)=>t.logger.error(`[${e}] ${n}`,r)}}get container(){return this.revoked?(this.detachedContainer??(this.detachedContainer=document.createElement("div")),this.detachedContainer):this.playerContainer}getState(e){return this.stateManager.getValue(e)}setState(e,t){this.revoked||this.stateManager.set(e,t)}defineState(e,t){this.revoked||this.stateManager.define(e,t)}on(e,t){return this.revoked?()=>{}:this.eventBus.on(e,t)}off(e,t){this.eventBus.off(e,t)}emit(e,t){this.revoked||this.eventBus.emit(e,t)}getPlugin(e){return this.getPluginFn(e)}onDestroy(e){this.cleanupFns.push(e)}subscribeToState(e){return this.revoked?()=>{}:this.stateManager.subscribe(e)}getProviderDiagnostics(){return this.getProviderDiagnosticsFn?this.getProviderDiagnosticsFn():{}}runCleanups(){for(let e of this.cleanupFns)try{e()}catch(t){this.logger.error("Cleanup function failed",{error:t})}this.cleanupFns=[]}revoke(){return this.revoked?!1:(this.revoked=!0,this.runCleanups(),!0)}restore(){this.revoked=!1}getCleanupFns(){return this.cleanupFns}};var Xe={MAX_ERRORS:20,MAX_TIME_RANGES:32,MAX_OBJECT_KEYS:64,MAX_ARRAY_ITEMS:50,MAX_NESTING_DEPTH:4,MAX_NODES:500},Er=new Set(["__proto__","constructor","prototype"]),Pi=/(token|secret|password|credential|auth|authorization|cookie|session|signature)/i,Mi=/^[A-Za-z][A-Za-z0-9_]{0,39}$/,Ci=new Set(["id","userid","viewerid","uid","email","ip","url","uri","src","href","key"]),wr=new Set(["hls.js","native","new","connecting","connected","disconnected","failed","closed","checking","completed","stable","have-local-offer","have-remote-offer","have-local-pranswer","have-remote-pranswer"]),An=!1,_i=new Set(["playback","network","media","source","player","access","unknown"]),Ai=["httpStatus","mediaErrorCode","networkState","readyState","attempts"],Ri=["retriesExhausted","reconnectExhausted","reconnecting","timedOut","stalled"];function Sr(i){if(typeof i!="string"||i.trim()==="")return null;try{let e=typeof document<"u"?document.baseURI:void 0,t=new URL(i,e);return t.protocol==="blob:"||t.protocol==="data:"?null:t.hostname||null}catch{return null}}function dn(i,e=1,t=new WeakSet,n={omitted:0}){if(i===void 0)return;if(e>Xe.MAX_NESTING_DEPTH){n.omitted++;return}if(n.nodes=(n.nodes??0)+1,n.nodes>Xe.MAX_NODES){n.omitted++;return}if(i===null)return null;if(typeof i=="boolean")return i;if(typeof i=="number")return Number.isFinite(i)?i:null;if(typeof i=="string"){if(wr.has(i))return i;n.omitted++;return}if(typeof i!="object"||typeof i.then=="function"||i instanceof Promise){n.omitted++;return}if(t.has(i)){n.omitted++;return}if(t.add(i),Array.isArray(i)){let a=[],c=Math.min(i.length,Xe.MAX_ARRAY_ITEMS);n.omitted+=i.length-c;for(let l=0;l<c;l++){if(n.nodes>=Xe.MAX_NODES){n.omitted+=c-l;break}try{let d=dn(i[l],e+1,t,n);d!==void 0&&a.push(d)}catch{n.omitted++}}return a}if(!Hi(i)){n.omitted++;return}let r=Object.create(null),s=Object.keys(i);for(let a=0;a<s.length;a++){if(a>=Xe.MAX_OBJECT_KEYS||n.nodes>=Xe.MAX_NODES){n.omitted+=s.length-a;break}let c=s[a];if(!Di(c)){n.omitted++;continue}try{let l=i[c],d=dn(l,e+1,t,n);d!==void 0&&(r[c]=d)}catch{n.omitted++}}return r}function Hi(i){try{let e=Object.getPrototypeOf(i);return e===null||e===Object.prototype}catch{return!1}}function Di(i){return Mi.test(i)&&!Er.has(i)&&!Ci.has(i.toLowerCase())&&!Pi.test(i)}function pn(i,e){let t=Object.create(null);if(An)return t;An=!0;try{Ii(t,i,e)}finally{An=!1}return t}function Ii(i,e,t){for(let n of e)if(!(!n||typeof n.id!="string")&&!Er.has(n.id)){if(typeof n.getDiagnostics!="function"){i[n.id]=null;continue}try{let r=n.getDiagnostics();if(r==null)i[n.id]=null;else if(typeof r.then=="function"||r instanceof Promise)i[n.id]={unavailable:!0};else{let s={omitted:0},a=dn(r,1,new WeakSet,s);i[n.id]=a!==void 0?a:{unavailable:!0},s.omitted>0&&t?.push(n.id)}}catch{i[n.id]={unavailable:!0}}}t?.sort()}function kr(i){if(i.context?.category&&_i.has(i.context.category))return i.context.category;let e=i.detail||{};return[401,403,451].includes(e.httpStatus)?"access":i.code==="MEDIA_NETWORK_ERROR"||i.code==="SOURCE_LOAD_FAILED"||e.type==="network"?"network":i.code==="MEDIA_DECODE_ERROR"||i.code==="MEDIA_APPEND_ERROR"||i.code==="MEDIA_BUFFER_FULL"||e.type==="media"?"media":i.code==="SOURCE_NOT_SUPPORTED"||i.code==="PLAYLIST_INVALID"||i.code==="PROVIDER_NOT_FOUND"?"source":i.code==="PLAYBACK_FAILED"?"playback":i.code==="PROVIDER_SETUP_FAILED"||i.code==="PLUGIN_SETUP_FAILED"||i.code==="PLUGIN_NOT_FOUND"?"player":e.mediaErrorCode===2?"network":e.mediaErrorCode===3?"media":e.mediaErrorCode===4?"source":"unknown"}function Lr(i,e=Xe.MAX_ERRORS){let t=[],n=new Set(Object.values(tt)),r=e>0?i.slice(-e):[];for(let s of r){let a=n.has(s.code)?s.code:"UNKNOWN_ERROR",c=kr(s),l=!!s.fatal,d=Number.isFinite(s.timestamp)?s.timestamp:Date.now(),E={code:a,category:c,fatal:l,timestamp:d};if(s.detail&&typeof s.detail=="object"){let A={},I=!1;for(let w of Ai){let k=s.detail[w];typeof k=="number"&&Number.isFinite(k)&&(A[w]=k,I=!0)}for(let w of Ri){let k=s.detail[w];typeof k=="boolean"&&(A[w]=k,I=!0)}I&&(E.detail=A)}t.push(E)}return t}function Rn(i,e,t){if(t||!i)return{playbackState:"destroyed",playing:!1,paused:!1,ended:!1,buffering:!1,seeking:!1,currentTime:null,duration:null,volume:null,muted:null,playbackRate:null,mediaType:null,live:null,seekableRange:null,liveEdge:null,liveLatency:null,dimensions:null,source:null};let n=i.snapshot(),r=Number.isFinite(n.currentTime)?n.currentTime:null,s=Number.isFinite(n.duration)?n.duration:null,a=Number.isFinite(n.volume)?n.volume:null,c=Number.isFinite(n.playbackRate)?n.playbackRate:null,l=null;(n.mediaType==="video"||n.mediaType==="audio")&&(l=n.mediaType);let d=null;n.seekableRange&&typeof n.seekableRange.start=="number"&&typeof n.seekableRange.end=="number"&&Number.isFinite(n.seekableRange.start)&&Number.isFinite(n.seekableRange.end)&&(d={start:n.seekableRange.start,end:n.seekableRange.end});let E=null,A=null;n.live&&(E=typeof n.liveEdge=="boolean"?n.liveEdge:null,A=Number.isFinite(n.liveLatency)?n.liveLatency:null);let I=null;if(e){let k=e.querySelector("video");k&&k.videoWidth>0&&k.videoHeight>0&&(I={width:k.videoWidth,height:k.videoHeight})}let w=null;return n.source&&n.source.src&&(w={hostname:Sr(n.source.src),...n.source.type?{type:n.source.type}:{}}),{playbackState:n.playbackState||"idle",playing:!!n.playing,paused:!!n.paused,ended:!!n.ended,buffering:!!n.buffering,seeking:!!n.seeking,currentTime:r,duration:s,volume:a,muted:typeof n.muted=="boolean"?n.muted:!1,playbackRate:c,mediaType:l,live:!!n.live,seekableRange:d,liveEdge:E,liveLatency:A,dimensions:I,source:w}}function Hn(i){let e=Date.now(),t=i.playerVersion;if(i.isDestroyed||!i.stateManager)return{schemaVersion:1,timestamp:e,playerVersion:t,playbackState:Rn(null,null,!0),errors:[],providers:Object.create(null),truncatedProviders:[]};let n=Rn(i.stateManager,i.container,!1),r=i.errorHandler?Lr(i.errorHandler.getHistory()):[],s=i.pluginManager?i.pluginManager.getReadyPlugins().filter(l=>l.type==="provider"):[],a=[],c=pn(s,a);return{schemaVersion:1,timestamp:e,playerVersion:t,playbackState:n,errors:r,providers:c,truncatedProviders:a}}var Dt=class{constructor(e,t,n,r){this.plugins=new Map;this.initPromises=new Map;this.destroyPromises=new Map;this.initializingStack=new Set;this.eventBus=e,this.stateManager=t,this.logger=n,this.container=r.container}register(e,t){if(this.plugins.has(e.id))throw new Error(`Plugin "${e.id}" is already registered`);this.validatePlugin(e);let n=new Ht(e.id,{stateManager:this.stateManager,eventBus:this.eventBus,logger:this.logger,container:this.container,getPlugin:r=>this.getReadyPlugin(r),getProviderDiagnostics:()=>this.getProviderDiagnostics()});this.plugins.set(e.id,{plugin:e,state:"registered",config:t,cleanupFns:[],api:n}),this.logger.info(`Plugin registered: ${e.id}`),this.eventBus.emit("plugin:registered",{name:e.id,type:e.type})}async unregister(e){let t=this.plugins.get(e);t&&(t.state==="ready"&&await this.destroyPlugin(e),this.plugins.delete(e),this.logger.info(`Plugin unregistered: ${e}`))}async initAll(){let e=this.resolveDependencyOrder();for(let t of e)await this.initPlugin(t)}async initPlugin(e){let t=this.plugins.get(e);if(!t)throw new Error(`Plugin "${e}" not found`);let n=this.destroyPromises.get(e);if(n&&await n,t.state==="ready")return;if(this.initializingStack.has(e))throw new Error(`Plugin "${e}" is already initializing (possible circular dependency)`);let r=this.initPromises.get(e);if(r)return r;if(t.state==="initializing"){let a=this.initPromises.get(e);return a||void 0}let s=(async()=>{this.initializingStack.add(e);try{for(let a of t.plugin.dependencies||[]){let c=this.plugins.get(a);if(!c)throw new Error(`Plugin "${e}" depends on missing plugin "${a}"`);c.state!=="ready"&&await this.initPlugin(a)}}finally{this.initializingStack.delete(e)}try{if(t.state="initializing",t.api.restore(),t.plugin.onStateChange){let a=this.stateManager.subscribe(t.plugin.onStateChange.bind(t.plugin));t.api.onDestroy(a)}if(t.plugin.onError){let a=this.eventBus.on("error",c=>{t.plugin.onError?.(c.originalError||new Error(c.message))});t.api.onDestroy(a)}await t.plugin.init(t.api,t.config),t.state="ready",this.logger.info(`Plugin ready: ${e}`),this.eventBus.emit("plugin:active",{name:e})}catch(a){throw t.state="error",t.error=a,t.api.runCleanups(),this.logger.error(`Plugin init failed: ${e}`,{error:a}),this.eventBus.emit("plugin:error",{name:e,error:a}),a}finally{this.initPromises.delete(e)}})();return this.initPromises.set(e,s),s}async destroyAll(){let e=this.resolveDependencyOrder().reverse();for(let t of e){let n=this.destroyPlugin(t);if(this.initPromises.has(t)){n.catch(()=>{});continue}await n}}async destroyPlugin(e){let t=this.destroyPromises.get(e);if(t)return t;let n=this.plugins.get(e);if(!n)return;let r=this.initPromises.get(e);if(!r&&n.state!=="ready")return;let s=(async()=>{if(r)try{await r}catch{}if(n.state!=="ready"){n.api.runCleanups();return}try{await n.plugin.destroy()}catch(a){this.logger.error(`Plugin destroy failed: ${e}`,{error:a})}finally{n.api.runCleanups(),n.state="registered",this.eventBus.emit("plugin:destroyed",{name:e})}})();this.destroyPromises.set(e,s);try{await s}finally{this.destroyPromises.get(e)===s&&this.destroyPromises.delete(e)}}abandonPlugin(e){let t=this.plugins.get(e);return!t||!this.destroyPromises.has(e)?!1:t.api.revoke()}getPlugin(e){let t=this.plugins.get(e);return t?t.plugin:null}getReadyPlugin(e){let t=this.plugins.get(e);return t?.state==="ready"?t.plugin:null}hasPlugin(e){return this.plugins.has(e)}getPluginState(e){return this.plugins.get(e)?.state??null}getPluginIds(){return Array.from(this.plugins.keys())}getReadyPlugins(){return Array.from(this.plugins.values()).filter(e=>e.state==="ready").map(e=>e.plugin)}getPluginsByType(e){return Array.from(this.plugins.values()).filter(t=>t.plugin.type===e).map(t=>t.plugin)}getProviderDiagnostics(){let e=this.getReadyPlugins().filter(t=>t.type==="provider");return pn(e)}selectProvider(e){let t=this.getPluginsByType("provider");for(let n of t){let r=n.canPlay;if(typeof r=="function"&&r(e))return n}return null}resolveDependencyOrder(){let e=new Set,t=new Set,n=[],r=(s,a=[])=>{if(e.has(s))return;if(t.has(s)){let l=[...a,s].join(" -> ");throw new Error(`Circular dependency detected: ${l}`)}let c=this.plugins.get(s);if(c){t.add(s);for(let l of c.plugin.dependencies||[])this.plugins.has(l)&&r(l,[...a,s]);t.delete(s),e.add(s),n.push(s)}};for(let s of this.plugins.keys())r(s);return n}validatePlugin(e){if(!e.id||typeof e.id!="string")throw new Error("Plugin must have a valid id");if(!e.name||typeof e.name!="string")throw new Error(`Plugin "${e.id}" must have a valid name`);if(!e.version||typeof e.version!="string")throw new Error(`Plugin "${e.id}" must have a valid version`);if(!e.type||typeof e.type!="string")throw new Error(`Plugin "${e.id}" must have a valid type`);if(typeof e.init!="function")throw new Error(`Plugin "${e.id}" must have an init() method`);if(typeof e.destroy!="function")throw new Error(`Plugin "${e.id}" must have a destroy() method`)}};function Dn(i){return i.querySelector("video")}function nt(i){let e=document,t=e.fullscreenElement??e.webkitFullscreenElement??null;return t&&i.contains(t)?!0:!!Dn(i)?.webkitDisplayingFullscreen}async function rt(i){let e=i;if(e.requestFullscreen){await e.requestFullscreen();return}if(e.webkitRequestFullscreen){await e.webkitRequestFullscreen();return}let t=Dn(i);if(t?.webkitEnterFullscreen){t.webkitEnterFullscreen();return}throw new Error("Fullscreen is not supported")}async function it(i){let e=Dn(i);if(e?.webkitDisplayingFullscreen){e.webkitExitFullscreen?.();return}let t=document;if(t.exitFullscreen){await t.exitFullscreen();return}t.webkitExitFullscreen&&await t.webkitExitFullscreen()}var Ni=":redacted",Oi=/^[0-9a-fA-F]{32,}$/,Fi=/^[A-Za-z0-9-]+$/;function Bi(i){try{return decodeURIComponent(i)}catch{return i}}function Vi(i){if(Oi.test(i))return!0;let e=i.split("_");return e.length<3||!e.every(t=>Fi.test(t))?!1:e.some(t=>/^[0-9a-fA-F]{16,}$/.test(t)||t.length>=20&&/[A-Za-z]/.test(t)&&/[0-9]/.test(t))}function ne(i){if(i)try{let e=new URL(i);if(e.protocol!=="http:"&&e.protocol!=="https:")return;let t=e.pathname.split("/").map(n=>Vi(Bi(n))?Ni:n).join("/");return`${e.origin}${t}`}catch{return}}var Tr=1e4,hn=class{constructor(e){this._currentProvider=null;this.destroyed=!1;this.seekingWhilePlaying=!1;this.seekResumeTimeout=null;this.initialSrcLoaded=!1;this.loadGeneration=0;this.requestedSource=null;this.providerTeardown=null;this.teardownWaits=new Set;this.pendingRecoveryAutoplay=null;this.playbackCommands=0;this.lastPlaybackCommand=null;this.pendingUnload=null;this.listenersWired=!1;this.readyEmitted=!1;this.fullscreenAnnounced=!1;this.unwireFullscreen=null;this.destroyPromise=null;this.initializing=null;if(typeof e.container=="string"){let t=document.querySelector(e.container);if(!t||!(t instanceof HTMLElement))throw new Error(`ScarlettPlayer: container not found: ${e.container}`);this.container=t}else if(e.container instanceof HTMLElement)this.container=e.container;else throw new Error("ScarlettPlayer requires a valid HTMLElement container or CSS selector");if(this.initialSrc=e.src,this.eventBus=new _t,this.stateManager=new Ct({autoplay:e.autoplay??!1,loop:e.loop??!1,volume:e.volume??1,muted:e.muted??!1,poster:e.poster??""}),this.logger=new At({level:e.logLevel??"warn",scope:"ScarlettPlayer"}),this.errorHandler=new Rt(this.eventBus,this.logger),this.pluginManager=new Dt(this.eventBus,this.stateManager,this.logger,{container:this.container}),this.eventBus.on("error",t=>{this.stateManager.set("error",t)}),this.eventBus.on("media:loaded",()=>{this.stateManager.set("error",null)}),this.eventBus.on("media:error",({error:t})=>{this.errorHandler.record(t,{channel:"media:error"})}),this.wireFullscreenListeners(),e.plugins)for(let t of e.plugins)this.pluginManager.register(t);this.logger.info("ScarlettPlayer constructed",{autoplay:e.autoplay,plugins:e.plugins?.length??0})}ensureInitialized(){return this.initializing?this.initializing:(this.initializing=this.runInitialization().finally(()=>{this.initializing=null}),this.initializing)}async runInitialization(){for(let e of this.pluginManager.getPluginIds()){if(this.destroyed)return;let t=this.pluginManager.getPlugin(e);!t||t.type==="provider"||this.pluginManager.getPluginState(e)==="registered"&&await this.pluginManager.initPlugin(e)}this.destroyed||(this.wireLifecycleListeners(),this.readyEmitted||(this.readyEmitted=!0,this.eventBus.emit("player:ready",void 0)))}wireLifecycleListeners(){this.listenersWired||(this.listenersWired=!0,this.eventBus.on("live:seektolive",()=>{this.destroyed||this.seekToLive()}),this.eventBus.on("media:load-request",async({src:e,autoplay:t})=>{this.stateManager.getValue("chromecastActive")||await this.load(e,{autoplay:t!==!1})}),this.eventBus.on("error:recovered",()=>{let e=this.pendingRecoveryAutoplay;!e||this.destroyed||(this.pendingRecoveryAutoplay=null,e.generation===this.loadGeneration&&(!e.shouldPlay||!this.stateManager.getValue("paused")||this.play().catch(t=>{this.logger.warn("Autoplay after recovery failed",{error:t?.message})})))}),this.eventBus.on("error:retry",async({src:e})=>{let t=this.stateManager.getValue("live"),n=this.stateManager.getValue("currentTime");await this.load(e),!this.destroyed&&(this.stateManager.getValue("error")||(t?this.seekToLive():n>0&&this.seek(n),!this.destroyed&&await this.play()))}))}async init(){this.checkDestroyed(),await this.ensureInitialized(),this.initialSrc&&!this.initialSrcLoaded&&(this.initialSrcLoaded=!0,await this.load(this.initialSrc))}async load(e,t){this.checkDestroyed(),this.initialSrcLoaded=!0;let n=++this.loadGeneration;this.requestedSource=e,this.pendingRecoveryAutoplay=null;let r=this.playbackCommands;try{if(this.logger.info("Loading source",{source:ne(e)}),this.stateManager.update({playing:!1,paused:!0,ended:!1,buffering:!0,currentTime:0,duration:0,bufferedAmount:0,playbackState:"loading",error:null,live:!1}),this._currentProvider){let c=this._currentProvider.id;this.logger.info("Destroying previous provider",{provider:c}),await this.waitForTeardown(this.pluginManager.destroyPlugin(c),c),this._currentProvider=null}if(this.providerTeardown&&await this.waitForTeardown(this.providerTeardown.promise,this.providerTeardown.providerId),await this.ensureInitialized(),n!==this.loadGeneration){this.logger.info("Load superseded by newer load call",{source:ne(e)});return}let s=this.pluginManager.selectProvider(e);if(!s){this.errorHandler.throw("PROVIDER_NOT_FOUND",`No provider found for source: ${e}`,{fatal:!0,context:{source:e}});return}if(this._currentProvider=s,this.logger.info("Provider selected",{provider:s.id}),await this.pluginManager.initPlugin(s.id),n!==this.loadGeneration){this.logger.info("Load superseded by newer load call",{source:ne(e)});return}if(this.stateManager.set("source",{src:e,type:this.detectMimeType(e)}),typeof s.loadSource=="function"&&await s.loadSource(e),n!==this.loadGeneration){this.logger.info("Load superseded by newer load call",{source:ne(e)});return}(t?.autoplay??this.stateManager.getValue("autoplay"))&&await this.play()}catch(s){if(n===this.loadGeneration){let a=this.playbackCommands!==r;this.pendingRecoveryAutoplay={generation:n,shouldPlay:a?this.lastPlaybackCommand==="play":!!(t?.autoplay??this.stateManager.getValue("autoplay"))},this.stateManager.getValue("error")?this.logger.error("Load failed",{source:ne(e),error:s.message}):this.errorHandler.handle(s,{operation:"load",source:ne(e)})}}}async unload(){if(this.checkDestroyed(),this.pendingUnload&&this.pendingUnload.generation===this.loadGeneration)return this.pendingUnload.promise;let e=this._currentProvider,t=this.requestedSource;if(!e&&t===null&&!this.providerTeardown)return;let n=++this.loadGeneration;this.pendingRecoveryAutoplay=null;let r=this.runUnload(n,e,t),s={generation:n,promise:r};this.pendingUnload=s;try{await r}finally{this.pendingUnload===s&&(this.pendingUnload=null)}}async runUnload(e,t,n){if(this.logger.info("Unloading source"),this._currentProvider=null,this.requestedSource=null,this.seekingWhilePlaying=!1,this.seekResumeTimeout!==null&&(clearTimeout(this.seekResumeTimeout),this.seekResumeTimeout=null),t){let s=this.pluginManager.destroyPlugin(t.id).catch(c=>{this.logger.error("Error destroying provider during unload",{provider:t.id,error:c.message})}),a={promise:s,providerId:t.id};this.providerTeardown=a;try{await this.waitForTeardown(s,t.id)}finally{this.providerTeardown===a&&(this.providerTeardown=null)}}else this.providerTeardown&&await this.waitForTeardown(this.providerTeardown.promise,this.providerTeardown.providerId);if(e!==this.loadGeneration)return;let r=this.stateManager.getValue("lowLatencyMode");this.stateManager.update({source:null,playbackState:"idle",playing:!1,paused:!0,ended:!1,buffering:!1,waiting:!1,seeking:!1,currentTime:0,duration:0,buffered:null,bufferedAmount:0,error:null,mediaType:"unknown",qualities:[],currentQuality:null,audioTracks:[],currentAudioTrack:null,textTracks:[],currentTextTrack:null,live:!1,liveEdge:!1,seekableRange:null,liveLatency:0,lowLatencyMode:!1}),r&&this.eventBus.emit("live:lowlatency",{enabled:!1}),this.logger.info("Source unloaded"),this.eventBus.emit("source:unloaded",{src:n})}async waitForTeardown(e,t){let n,r,s=new Promise(a=>{r=a,n=setTimeout(()=>{this.logger.warn(`Provider teardown did not settle within ${Tr} ms: its init() or destroy() is still pending; cutting it off and going ahead. A load() that needs this provider again still waits for it`,{provider:t}),this.isolateProvider(t),a()},Tr)});this.teardownWaits.add(r);try{await Promise.race([e,s])}finally{clearTimeout(n),this.teardownWaits.delete(r)}}isolateProvider(e){if(this.pluginManager.abandonPlugin(e))for(let t of Array.from(this.container.querySelectorAll("video, audio"))){try{t.pause()}catch{}t.remove()}}async play(){this.checkDestroyed(),this.playbackCommands++,this.lastPlaybackCommand="play",this.pendingRecoveryAutoplay&&(this.pendingRecoveryAutoplay.shouldPlay=!0);try{this.logger.debug("Play requested"),this.eventBus.emit("playback:play",void 0)}catch(e){this.errorHandler.handle(e,{operation:"play"})}}pause(){this.checkDestroyed(),this.playbackCommands++,this.lastPlaybackCommand="pause",this.pendingRecoveryAutoplay&&(this.pendingRecoveryAutoplay.shouldPlay=!1);try{this.logger.debug("Pause requested"),this.seekingWhilePlaying=!1,this.seekResumeTimeout!==null&&(clearTimeout(this.seekResumeTimeout),this.seekResumeTimeout=null),this.eventBus.emit("playback:pause",void 0)}catch(e){this.errorHandler.handle(e,{operation:"pause"})}}seek(e){if(this.checkDestroyed(),!Number.isFinite(e)){this.logger.warn("Invalid seek time",{time:e});return}try{this.logger.debug("Seek requested",{time:e}),this.stateManager.getValue("playing")&&(this.seekingWhilePlaying=!0),this.seekResumeTimeout!==null&&(clearTimeout(this.seekResumeTimeout),this.seekResumeTimeout=null),this.eventBus.emit("playback:seeking",{time:e}),this.stateManager.set("currentTime",e),this.seekingWhilePlaying&&(this.seekResumeTimeout=setTimeout(()=>{this.seekingWhilePlaying&&this.stateManager.getValue("playing")&&(this.logger.debug("Resuming playback after seek"),this.seekingWhilePlaying=!1,this.eventBus.emit("playback:play",void 0)),this.seekResumeTimeout=null},300))}catch(t){this.errorHandler.handle(t,{operation:"seek",time:e})}}setVolume(e){this.checkDestroyed();let t=Math.max(0,Math.min(1,e));this.stateManager.set("volume",t),this.eventBus.emit("volume:change",{volume:t,muted:this.stateManager.getValue("muted")})}setMuted(e){this.checkDestroyed(),this.stateManager.set("muted",e),this.eventBus.emit("volume:mute",{muted:e})}setPlaybackRate(e){this.checkDestroyed();let t=Math.max(.0625,Math.min(16,e));this.stateManager.set("playbackRate",t),this.eventBus.emit("playback:ratechange",{rate:t})}setAutoplay(e){this.checkDestroyed(),this.stateManager.set("autoplay",e),this.logger.debug("Autoplay set",{autoplay:e})}setPoster(e){this.checkDestroyed(),this.stateManager.set("poster",e),this.logger.debug("Poster set",{poster:ne(e)})}on(e,t){return this.checkDestroyed(),this.eventBus.on(e,t)}once(e,t){return this.checkDestroyed(),this.eventBus.once(e,t)}getPlugin(e){return this.checkDestroyed(),this.pluginManager.getPlugin(e)}registerPlugin(e){this.checkDestroyed(),this.pluginManager.register(e)}getState(){return this.checkDestroyed(),this.stateManager.snapshot()}subscribeToState(e){return this.checkDestroyed(),this.stateManager.subscribe(e)}getQualities(){if(this.checkDestroyed(),!this._currentProvider)return[];let e=this._currentProvider;return typeof e.getLevels=="function"?e.getLevels():[]}setQuality(e){if(this.checkDestroyed(),!this._currentProvider){this.logger.warn("No provider available for quality change");return}let t=this._currentProvider;if(typeof t.setLevel=="function"){if(e!==-1){let n=this.getQualities();if(n.length>0&&(e<0||e>=n.length)){this.logger.warn(`Invalid quality index: ${e} (available: ${n.length})`);return}}t.setLevel(e),this.eventBus.emit("quality:change",{quality:e===-1?"auto":`level-${e}`,auto:e===-1})}}getCurrentQuality(){if(this.checkDestroyed(),!this._currentProvider)return-1;let e=this._currentProvider;return typeof e.getCurrentLevel=="function"?e.getCurrentLevel():-1}wireFullscreenListeners(){let e=()=>{this.fullscreenAnnounced=!0,this.setFullscreenState(nt(this.container))};document.addEventListener("fullscreenchange",e),document.addEventListener("webkitfullscreenchange",e),this.container.addEventListener("webkitbeginfullscreen",e,!0),this.container.addEventListener("webkitendfullscreen",e,!0),this.unwireFullscreen=()=>{document.removeEventListener("fullscreenchange",e),document.removeEventListener("webkitfullscreenchange",e),this.container.removeEventListener("webkitbeginfullscreen",e,!0),this.container.removeEventListener("webkitendfullscreen",e,!0)}}setFullscreenState(e){this.stateManager.getValue("fullscreen")!==e&&(this.stateManager.set("fullscreen",e),this.eventBus.emit("fullscreen:change",{fullscreen:e}))}async requestFullscreen(){this.checkDestroyed(),this.fullscreenAnnounced=!1;try{await rt(this.container),this.fullscreenAnnounced||(this.stateManager.set("fullscreen",!0),this.eventBus.emit("fullscreen:change",{fullscreen:!0}))}catch(e){this.logger.error("Fullscreen request failed",{error:e})}}async exitFullscreen(){this.checkDestroyed(),this.fullscreenAnnounced=!1;try{await it(this.container),this.fullscreenAnnounced||(this.stateManager.set("fullscreen",!1),this.eventBus.emit("fullscreen:change",{fullscreen:!1}))}catch(e){this.logger.error("Exit fullscreen failed",{error:e})}}async toggleFullscreen(){this.fullscreen?await this.exitFullscreen():await this.requestFullscreen()}requestAirPlay(){this.checkDestroyed();let e=this.pluginManager.getPlugin("airplay");e&&typeof e.showPicker=="function"?e.showPicker():this.logger.warn("AirPlay plugin not available")}async requestChromecast(){this.checkDestroyed();let e=this.pluginManager.getPlugin("chromecast");e&&typeof e.requestSession=="function"?await e.requestSession():this.logger.warn("Chromecast plugin not available")}stopCasting(){this.checkDestroyed();let e=this.pluginManager.getPlugin("airplay");e&&typeof e.stop=="function"&&e.stop();let t=this.pluginManager.getPlugin("chromecast");t&&typeof t.stopSession=="function"&&t.stopSession()}seekToLive(){if(this.checkDestroyed(),!this.stateManager.getValue("live")){this.logger.warn("Not a live stream");return}if(this._currentProvider){let r=this._currentProvider;if(typeof r.getLiveInfo=="function"){let s=r.getLiveInfo();if(s?.liveSyncPosition!==void 0){this.seek(s.liveSyncPosition);return}}}let t=this.stateManager.getValue("seekableRange");if(t?.end!==void 0){this.seek(t.end);return}let n=this.stateManager.getValue("duration");Number.isFinite(n)&&n>0&&this.seek(n)}destroy(){return this.destroyPromise?this.destroyPromise:this.destroyed?Promise.resolve():(this.destroyPromise=(async()=>{this.logger.info("Destroying player"),this.destroyed=!0,this.loadGeneration++,this.pendingRecoveryAutoplay=null;for(let e of this.teardownWaits)e();this.teardownWaits.clear(),this.seekResumeTimeout!==null&&(clearTimeout(this.seekResumeTimeout),this.seekResumeTimeout=null),this.unwireFullscreen?.(),this.unwireFullscreen=null,this.eventBus.emit("player:destroy",void 0);try{await this.pluginManager.destroyAll()}catch(e){this.logger.error("Error during plugin destruction",e)}this.eventBus.destroy(),this.stateManager.destroy(),this.logger.info("Player destroyed")})(),this.destroyPromise)}getDiagnostics(){return Hn({stateManager:this.stateManager,errorHandler:this.errorHandler,pluginManager:this.pluginManager,container:this.container,isDestroyed:this.destroyed,playerVersion:_n})}get playing(){return this.stateManager.getValue("playing")}get paused(){return this.stateManager.getValue("paused")}get currentTime(){return this.stateManager.getValue("currentTime")}get duration(){return this.stateManager.getValue("duration")}get volume(){return this.stateManager.getValue("volume")}get muted(){return this.stateManager.getValue("muted")}get playbackRate(){return this.stateManager.getValue("playbackRate")}get bufferedAmount(){return this.stateManager.getValue("bufferedAmount")}get currentProvider(){return this._currentProvider}get fullscreen(){return this.stateManager.getValue("fullscreen")}get live(){return this.stateManager.getValue("live")}get autoplay(){return this.stateManager.getValue("autoplay")}get poster(){return this.stateManager.getValue("poster")}checkDestroyed(){if(this.destroyed)throw new Error("Cannot call methods on destroyed player")}detectMimeType(e){let t=e;try{t=new URL(e).pathname}catch{let r=e.split("?")[0]??e;t=r.split("#")[0]??r}switch(t.split(".").pop()?.toLowerCase()??""){case"m3u8":return"application/x-mpegURL";case"mpd":return"application/dash+xml";case"mp4":case"m4v":return"video/mp4";case"webm":return"video/webm";case"ogg":case"ogv":return"video/ogg";case"mov":return"video/quicktime";case"mkv":return"video/x-matroska";case"mp3":return"audio/mpeg";case"wav":return"audio/wav";case"flac":return"audio/flac";case"aac":case"m4a":return"audio/mp4";default:return"video/mp4"}}};async function In(i){let e=new hn(i);return await e.init(),e}function Nn(i){return i<10?`0${i}`:`${i}`}function Ie(i){if(!isFinite(i)||isNaN(i))return"0:00";let e=Math.abs(i),t=Math.floor(e/3600),n=Math.floor(e%3600/60),r=Math.floor(e%60),s=i<0?"-":"";return t>0?`${s}${t}:${Nn(n)}:${Nn(r)}`:`${s}${n}:${Nn(r)}`}function Je(i){return!Number.isFinite(i)||i<=0?"LIVE":`-${Ie(i)}`}var It={play:"M8 5v14l11-7z",volumeHigh:"M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z",volumeMuted:"M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"};var fn=new Map;function On(i,e){if(typeof document>"u")return()=>{};let t=document.getElementById(i),n=fn.get(i);(!n||!t)&&(n={generation:(n?.generation??0)+1,holders:0,element:t},fn.set(i,n)),n.holders+=1;let{generation:r}=n;if(!t){let a=document.createElement("style");a.id=i,a.textContent=e,document.head.appendChild(a),n.element=a}let s=!1;return()=>{if(s)return;s=!0;let a=fn.get(i);!a||a.generation!==r||(a.holders-=1,!(a.holders>0)&&(fn.delete(i),a.element?.remove()))}}var Fn={};bi(Fn,{createHlsInstance:()=>Gi,describeSupport:()=>$i,getHlsConstructor:()=>Qi,isHLSSupported:()=>zi,isHlsJsSupported:()=>Pr,loadHlsJs:()=>Wi,resetLoader:()=>ji,supportsNativeHLS:()=>xr});var Ee=null,yt=null,Ui=["application/vnd.apple.mpegurl","application/x-mpegURL"];function xr(){if(typeof document>"u")return!1;let i=document.createElement("video");return Ui.some(e=>i.canPlayType(e)!=="")}function Pr(){return Ee?Ee.isSupported():typeof window>"u"?!1:!!(window.MediaSource||window.WebKitMediaSource)}function zi(){return xr()||Pr()}function $i(){let i=typeof document>"u"?null:document.createElement("video"),e=n=>i?i.canPlayType(n):"",t=typeof window>"u"?{}:window;return{canPlayType:{"application/vnd.apple.mpegurl":e("application/vnd.apple.mpegurl"),"application/x-mpegURL":e("application/x-mpegURL")},MediaSource:typeof t.MediaSource,ManagedMediaSource:typeof t.ManagedMediaSource,WebKitMediaSource:typeof t.WebKitMediaSource,hlsJsLoaded:Ee!==null,hlsJsSupported:Ee?Ee.isSupported():null,userAgent:typeof navigator>"u"?"":navigator.userAgent}}var Ki=1e3;async function qi(i){try{return await i()}catch{return await new Promise(e=>setTimeout(e,Ki)),i()}}async function Wi(){return Ee||yt||(yt=(async()=>{try{if(Ee=(await qi(()=>import("./hls-SXYGB37P.js"))).default,!Ee.isSupported())throw new Error("hls.js is not supported in this browser");return Ee}catch(i){throw yt=null,new Error(`Failed to load hls.js: ${i instanceof Error?i.message:"Unknown error"}`)}})(),yt)}function Gi(i){if(!Ee)throw new Error("hls.js is not loaded. Call loadHlsJs() first.");return new Ee(i)}function Qi(){return Ee}function ji(){Ee=null,yt=null}function st(i){if(i.name)return i.name;if(i.height){let e={2160:"4K",1440:"1440p",1080:"1080p",720:"720p",480:"480p",360:"360p",240:"240p",144:"144p"},t=Object.keys(e).map(Number).sort((n,r)=>Math.abs(n-i.height)-Math.abs(r-i.height))[0];return Math.abs(t-i.height)<=20?e[t]:`${i.height}p`}return i.bitrate?Yi(i.bitrate):"Unknown"}function Yi(i){return i>=1e6?`${(i/1e6).toFixed(1)} Mbps`:i>=1e3?`${Math.round(i/1e3)} Kbps`:`${i} bps`}function Mr(i,e){return i.map((t,n)=>({index:n,width:t.width||0,height:t.height||0,bitrate:t.bitrate||0,label:st(t),codec:t.codecSet}))}function Cr(i){if(i!==void 0&&i>0)return i;let t=navigator.connection;if(t?.downlink&&t.downlink>0){let n=t.downlink*1e6;return Math.round(n*.85)}return 5e5}function Ne(i){return typeof i=="number"&&Number.isFinite(i)?i:null}function Xi(i){if(!i)return null;let e=Ne(i.fragmentStart)??Ne(i.fragments?.[0]?.start)??0,t=Ne(i.totalduration),n=Ne(i.edge)??(t===null?null:e+t);return n===null?null:{start:e,end:n}}function _r(i){let e=i?.seekable;if(!e||e.length===0)return null;let t=e.start(0),n=e.end(e.length-1);return!Number.isFinite(t)||!Number.isFinite(n)?null:{start:t,end:n}}function Ji(i){if(!i)return null;let e=Ne(i.targetduration);return Ne(i.partHoldBack)??Ne(i.holdBack)??(e!==null?e*3:null)}function Zi(i,e){let t=Ne(i?.targetduration),n=t!==null?t/2:e/2;return Math.max(1.5,Ne(i?.partTarget)??n)}function at(i){if(i.kind==="hls"){let{hls:a,details:c}=i,l=a.media,d=Xi(c)??_r(l),E=Ne(a.targetLatency)??Ji(c)??3,A=Ne(a.latency)??(d&&l?Math.max(0,d.end-l.currentTime):null);if(A===null&&d===null)return null;let I=A??0;return{latency:I,targetLatency:E,atEdge:I<=E+Zi(c,E),seekableRange:d,lowLatency:i.lowLatencyRequested!==!1&&(!!c?.partList?.length||c?.canBlockReload===!0)}}let{media:e}=i,t=_r(e);if(!t)return null;let n=i.targetLatency??3,r=i.targetLatency===void 0?7:Math.max(1.5,i.targetLatency/2),s=Math.max(0,t.end-e.currentTime);return{latency:s,targetLatency:n,atEdge:s<=n+r,seekableRange:t,lowLatency:i.lowLatency===!0}}function Bn(i,e){if(!e)return;let t=i.getState("liveLatency");Math.abs(t-e.latency)>.05&&(i.setState("liveLatency",e.latency),i.emit("live:latency",{latency:e.latency})),i.getState("liveEdge")!==e.atEdge&&(i.setState("liveEdge",e.atEdge),i.emit("live:edgechange",{atEdge:e.atEdge}));let n=e.seekableRange;if(n){let r=i.getState("seekableRange");(!r||Math.abs(r.start-n.start)>.05||Math.abs(r.end-n.end)>.05)&&(i.setState("seekableRange",{start:n.start,end:n.end}),i.emit("live:seekablerange",{start:n.start,end:n.end}))}i.getState("lowLatencyMode")!==e.lowLatency&&(i.setState("lowLatencyMode",e.lowLatency),i.emit("live:lowlatency",{enabled:e.lowLatency}))}function Nt(i){i.getState("lowLatencyMode")&&(i.setState("lowLatencyMode",!1),i.emit("live:lowlatency",{enabled:!1})),i.setState("liveLatency",0),i.setState("liveEdge",!1),i.setState("seekableRange",null)}var Vn={NETWORK_ERROR:"networkError",MEDIA_ERROR:"mediaError",KEY_SYSTEM_ERROR:"keySystemError",MUX_ERROR:"muxError",OTHER_ERROR:"otherError"};function es(i){switch(i){case Vn.NETWORK_ERROR:return"network";case Vn.MEDIA_ERROR:return"media";case Vn.MUX_ERROR:return"mux";default:return"other"}}function ts(i){let e=i.frag,t=i.response,n=i.context;return{type:es(i.type),details:i.details||"Unknown error",fatal:i.fatal||!1,url:i.url??e?.url??t?.url??n?.url,reason:i.reason,response:i.response}}function ns(i){return`audio-${i}`}function Rr(i){if(!i)return-1;let e=/^audio-(0|[1-9]\d*)$/.exec(i);return e?Number.parseInt(e[1],10):-1}function rs(i,e,t){return{id:ns(e),label:i.name||i.lang||`Audio ${e+1}`,language:i.lang,active:t}}function Ar(i,e){if(!i||typeof i!="object")return null;let{type:t,stats:n}=i;if(t!=="main"&&t!=="audio"&&t!=="subtitle")return null;let r=n?.loading?.start,s=n?.loading?.end,a=n?.loaded;return typeof r!="number"||!Number.isFinite(r)||typeof s!="number"||!Number.isFinite(s)||s<r||typeof a!="number"||!Number.isFinite(a)||a<0?null:{durationMs:s-r,bytes:a,ok:e,kind:t}}function Hr(i,e,t){let n=[],r=(c,l)=>{i.on(c,l),n.push({event:c,handler:l})};r("hlsManifestParsed",(c,l)=>{e.logger.debug("HLS manifest parsed",{levels:l.levels.length});let d=l.levels.map((E,A)=>({id:`level-${A}`,label:st(E),width:E.width,height:E.height,bitrate:E.bitrate,active:A===i.currentLevel}));e.setState("qualities",d),t.isSessionCurrent?.()!==!1&&(e.emit("quality:levels",{levels:d.map(E=>({id:E.id,label:E.label}))}),t.onManifestParsed?.(l.levels,l))}),r("hlsLevelSwitched",(c,l)=>{let d=i.levels[l.level],E=t.getIsAutoQuality?.()??i.autoLevelEnabled;if(e.logger.debug("HLS level switched",{level:l.level,height:d?.height,auto:E}),d){let A=E?`Auto (${st(d)})`:st(d);e.setState("currentQuality",{id:E?"auto":`level-${l.level}`,label:A,width:d.width,height:d.height,bitrate:d.bitrate,active:!0})}e.emit("quality:change",{quality:d?`level-${l.level}`:"auto",auto:E}),t.onLevelSwitched?.(l.level)});let s=(c,l)=>{let d=c.map((E,A)=>rs(E,A,A===l));e.setState("audioTracks",d),e.setState("currentAudioTrack",d[l]??null)};r("hlsAudioTracksUpdated",(c,l)=>{let d=l.audioTracks??[];e.logger.debug("HLS audio tracks updated",{tracks:d.length}),s(d,i.audioTrack),t.onAudioTracksUpdated?.(d)}),r("hlsAudioTrackSwitched",(c,l)=>{e.logger.debug("HLS audio track switched",{id:l.id}),s(i.audioTracks??[],l.id),t.onAudioTrackSwitched?.(l.id)});let a=0;return r("hlsFragLoaded",(c,l)=>{let d=Ar(l?.frag,!0);d&&e.emit("media:segment",d);let E=Date.now();E-a>=2e3&&i.bandwidthEstimate&&(a=E,e.setState("bandwidth",Math.round(i.bandwidthEstimate))),t.onFragLoaded?.()}),r("hlsFragBuffered",()=>{e.setState("buffering",!1),t.onBufferUpdate?.(),t.onFragBuffered?.()}),r("hlsFragLoading",()=>{e.setState("buffering",!0)}),r("hlsLevelLoaded",(c,l)=>{l.details&&t.onPlaylistDetails?.(l.details),l.details?.live!==void 0&&(e.setState("live",l.details.live),l.details.live?(t.onLevelDetails?.(l.details),Bn(e,at({kind:"hls",hls:i,details:l.details,lowLatencyRequested:t.isLowLatencyRequested?.()??!0}))):Nt(e),t.onLiveUpdate?.())}),r("hlsError",(c,l)=>{let d=ts(l);if(!d.fatal&&(d.details==="fragLoadError"||d.details==="fragLoadTimeOut")){let A=Ar(l.frag,!1);A&&e.emit("media:segment",A)}!d.fatal&&(d.details?.includes("bufferStalledError")||l.reason?.includes("buffer holes"))?e.logger.debug(`HLS buffer recovery: ${d.reason||d.details}`,{details:d.details,reason:d.reason}):d.fatal?e.logger.error(`HLS fatal error: ${d.details} (type=${d.type})`,{type:d.type,details:d.details,status:d.response?.code,url:ne(d.url)}):e.logger.warn(`HLS error: ${d.details} (type=${d.type}, fatal=${d.fatal})`,{type:d.type,details:d.details,fatal:d.fatal,status:d.response?.code,url:ne(d.url)}),t.onError?.(d)}),()=>{for(let{event:c,handler:l}of n)i.off(c,l);n.length=0,e.setState("audioTracks",[]),e.setState("currentAudioTrack",null)}}function Un(i,e,t,n,r){let s=[],a=null,c=null,l=i.currentTime,d=(w,k)=>{let z=B=>{w==="timeupdate"&&i.currentTime!==l&&(l=i.currentTime,c=Date.now()),w!=="error"&&(a=w),k(B)};i.addEventListener(w,z),s.push({event:w,handler:z})},E=()=>{i.ended||!e.getState("ended")||(e.setState("ended",!1),e.setState("playbackState",i.paused?"paused":"playing"))};d("play",()=>{e.setState("paused",!1),E()});let A=()=>{!i.seeking&&e.getState("seeking")&&(e.setState("seeking",!1),r?.onSeekingReconciled?.())};d("playing",()=>{A(),e.setState("playing",!0),e.setState("paused",!1),e.setState("waiting",!1),e.setState("buffering",!1),e.setState("playbackState","playing"),E(),n&&(n.corePauseRequested=!1),n?.corePlayRequested?n.corePlayRequested=!1:e.emit("playback:play",void 0)}),d("pause",()=>{e.setState("playing",!1),e.setState("paused",!0),e.setState("playbackState","paused"),n&&(n.corePlayRequested=!1),n?.corePauseRequested?n.corePauseRequested=!1:e.emit("playback:pause",void 0)}),d("ended",()=>{e.setState("playing",!1),e.setState("ended",!0),e.setState("playbackState","ended"),e.emit("playback:ended",void 0)}),d("timeupdate",()=>{e.setState("currentTime",i.currentTime),e.emit("playback:timeupdate",{currentTime:i.currentTime}),(e.getState("live")||!Number.isFinite(i.duration))&&Bn(e,t?t():at({kind:"media",media:i}))}),d("durationchange",()=>{let w=i.duration;Number.isNaN(w)?e.setState("duration",0):Number.isFinite(w)?(r?.native&&e.getState("live")===!0&&(e.setState("live",!1),Nt(e),e.logger.info("Native live stream ended (finite duration)")),e.setState("duration",w||0)):(e.setState("live",!0),e.setState("duration",0)),e.emit("media:loadedmetadata",{duration:e.getState("duration")})}),d("waiting",()=>{e.setState("waiting",!0),e.setState("buffering",!0),e.emit("media:waiting",void 0)}),d("canplay",()=>{e.setState("waiting",!1),e.setState("playbackState","ready"),e.emit("media:canplay",void 0)}),d("canplaythrough",()=>{e.setState("buffering",!1),e.emit("media:canplaythrough",void 0)}),d("progress",()=>{if(i.buffered.length>0){let w=i.buffered.end(i.buffered.length-1),k=i.duration>0?w/i.duration:0;e.setState("bufferedAmount",k),e.setState("buffered",i.buffered),e.emit("media:progress",{buffered:k})}}),d("seeking",()=>{e.setState("currentTime",i.currentTime),e.setState("seeking",!0),E()}),d("seeked",()=>{e.setState("seeking",!1),e.emit("playback:seeked",{time:i.currentTime})}),d("volumechange",()=>{e.setState("volume",i.volume),e.setState("muted",i.muted),e.emit("volume:change",{volume:i.volume,muted:i.muted})}),d("ratechange",()=>{e.setState("playbackRate",i.playbackRate),e.emit("playback:ratechange",{rate:i.playbackRate})}),d("loadedmetadata",()=>{A(),e.setState("duration",i.duration)}),d("error",()=>{let w=i.error;if(w){if(w.code===4&&i.networkState===3&&!i.currentSrc&&!i.getAttribute("src")){e.logger.debug("Video element released its source (not a playback error)",{code:w.code,readyState:i.readyState});return}let k=null;if(w.code===4&&i.readyState===0){let Z=r?.reload?.()??null;if(Z){if(!Z.report){e.logger.info("Native reload failed (not reported)",{phase:Z.phase,attempt:Z.attempt,code:w.code,networkState:i.networkState,currentSrcSet:!!i.currentSrc,msSinceProgress:c===null?void 0:Date.now()-c,lastEvent:a??void 0,visibility:typeof document<"u"?document.visibilityState:void 0});return}k={reconnecting:!0,attempts:Z.attempt}}}e.logger.error("Video element error",{code:w.code,message:w.message});let z=w.code===4?"Media source not supported":w.code===2?"Media network error":"Video playback error",B=new Error(w.message||z);typeof w.code=="number"&&w.code>0&&Object.assign(B,{code:w.code,detail:{mediaErrorCode:w.code,networkState:i.networkState,readyState:i.readyState,...k}}),e.emit("media:error",{error:B})}}),d("enterpictureinpicture",()=>{e.setState("pip",!0),e.logger.debug("PiP: entered (standard)")}),d("leavepictureinpicture",()=>{e.setState("pip",!1),e.logger.debug("PiP: exited (standard)"),(!i.paused||e.getState("playing"))&&i.play().catch(()=>{})});let I=i;if("webkitPresentationMode"in i){let w=I.webkitPresentationMode;d("webkitpresentationmodechanged",()=>{let k=I.webkitPresentationMode,z=w==="picture-in-picture"&&k==="inline";w=k;let B=k==="picture-in-picture";e.setState("pip",B),e.logger.debug(`PiP: mode changed to ${k} (webkit)`),z&&i.paused&&i.play().catch(()=>{})})}return()=>{for(let{event:w,handler:k}of s)i.removeEventListener(w,k);s.length=0}}var is=["loadedmetadata","loadeddata","resize","playing"],ss=["addtrack","removetrack","change"];function zn(i){return typeof i=="object"&&i!==null&&typeof i.length=="number"}function Dr(i){let e=null,t=!1,n=!1,r=!1,s=null,a=[],c=null,l=!1,d=()=>t?"video":n?"audio":"unknown",E=()=>{let k=d();k!==c&&(c=k,i.setState("mediaType",k))},A=()=>{let k=s;if(!k)return;if(r&&k.videoWidth>0){t=!0;return}if(k.readyState<1)return;let z=k.videoTracks,B=k.audioTracks;if(zn(z)){if(z.length>0){t=!0;return}zn(B)&&B.length>0&&(n=!0)}},I=()=>{l||(A(),E())},w=()=>{for(let k of a)k();a=[],s=null};return{beginSource(k){l||e!==k&&(e=k,t=!1,n=!1,r=!1,c=null,E())},attach(k){if(!l){w(),s=k,r=!1;for(let z of is){let B=()=>{r=!0,I()};k.addEventListener(z,B),a.push(()=>k.removeEventListener(z,B))}for(let z of[s.videoTracks,s.audioTracks])if(!(!zn(z)||typeof z.addEventListener!="function"))for(let B of ss){let Z=()=>I();z.addEventListener(B,Z),a.push(()=>z.removeEventListener?.(B,Z))}I()}},noteManifestParsed(k){if(l||!k)return;let z=typeof k.video=="boolean"?k.video:null,B=typeof k.audio=="boolean"?k.audio:null;z===!0?t=!0:z===!1&&B===!0&&(n=!0),E()},evaluate:I,current(){return d()},destroy(){l||(l=!0,w())}}}var $n="Invalid playlist document",as=["level","audioTrack","subtitleTrack"];function os(i,e){if(typeof i!="string"||i.length===0)return!1;let t=i.trimStart();return t.startsWith("#EXTM3U")?e&&as.includes(e)?/^#EXT(?:INF|-X-TARGETDURATION):/m.test(t):!0:!1}function Ir(i){let e=i.DefaultConfig.loader;return class extends e{load(n,r,s){let a={...s,onSuccess:(c,l,d,E)=>{if(!os(c?.data,d?.type)){s.onError({code:0,text:$n},d,E,l);return}s.onSuccess(c,l,d,E)}};super.load(n,r,a)}}}var Nr=typeof __PKG_VERSION__<"u"?__PKG_VERSION__:"0.0.0-dev";function ls(i){let e=`'${i.canPlayType["application/vnd.apple.mpegurl"]}'/'${i.canPlayType["application/x-mpegURL"]}'`,t=i.hlsJsLoaded?`isSupported ${String(i.hlsJsSupported)}`:"not loaded";return[`native: ${e}`,`MediaSource: ${i.MediaSource}`,`ManagedMediaSource: ${i.ManagedMediaSource}`,`WebKitMediaSource: ${i.WebKitMediaSource}`,`hls.js: ${t}`].join(", ")}var us={debug:!1,autoStartLoad:!0,startPosition:-1,lowLatencyMode:!1,maxBufferLength:30,maxMaxBufferLength:600,backBufferLength:30,enableWorker:!0,capLevelToPlayerSize:!0,maxNetworkRetries:3,maxMediaRetries:2,retryDelayMs:1e3,retryBackoffFactor:2,loadTimeoutMs:3e4,autoReconnect:!0,reconnectBaseDelayMs:2e3,reconnectMaxDelayMs:3e4,reconnectWindowMs:3e5,stallTimeoutMs:12e4,validatePlaylists:!0},cs=1.1,ds=["manifestLoadError","manifestLoadTimeOut","manifestParsingError"],Or=1e4,ps=1e3,hs=4e3,Fr=1e3,We="Video took too long to load (network timeout)";function Kn(i){return{type:"network",details:We,fatal:!0,timedOut:!0,attempts:i}}function Br(i,e){let t=i?.code,r={type:(e==="initial"?t!==MediaError.MEDIA_ERR_DECODE:t===MediaError.MEDIA_ERR_NETWORK)?"network":"media",details:i?.message||(e==="initial"?"Failed to load HLS source":"Native HLS playback error"),fatal:!0};return typeof t=="number"&&t>0&&(r.mediaErrorCode=t),i?.message&&(r.mediaErrorMessage=i.message),r}function Vr(i,e,t){let n={...us,...t},r=null,s=null,a=null,c=!1,l=null,d=null,E=null,A=!0,I={corePlayRequested:!1,corePauseRequested:!1},w=null,k=null,z=null,B=null,Z=null,b=0,$=null,ee=null,K=0,W=0,v=null,V=0,G=0,H=10,ue=5e3,he=!1,M=null,R=0,D=0,Q=0,se=null,we=null,ve=!1,fe=!1,ge=!1,xe=0,Pe=!1,Ue=null,ot=!1,Oe=0,Le=null,pe=0,Me=0,Ce=0,lt=0,wt=0,St=15e3,Fe=0,Te=!1,ze=!1,ce=!1,Be=!1,Se=0,Ze=null,ut=0,me=0,ct=!1,ke=0,ye=0,Ve=null,_e=0,Ae=!1,de="none",Ge=null,et=0,Qe=!1,rn=0,kt=0,f=null,y=!1,N=()=>{let o=s&&!c?at({kind:"hls",hls:s,details:k,lowLatencyRequested:n.lowLatencyMode===!0}):a?at({kind:"media",media:a,targetLatency:B??void 0,lowLatency:z?.lowLatency}):null;return o&&(z=o,s&&!c&&(B=o.targetLatency)),o},F=()=>a?.seekable?.length?a.seekable.end(a.seekable.length-1):void 0,x=(o,u)=>{if(s&&!c&&typeof s.liveSyncPosition=="number")return s.liveSyncPosition;let p=F()??o?.seekableRange?.end;return p!==void 0?Math.max(0,p-u):void 0},O=o=>{if(!a)return o;if(r?.getState("live")){let u=N(),p=(s&&!c?s.targetLatency:void 0)||u?.targetLatency||3,h=u?.seekableRange?.start??0,g=x(u,p);if(g!==void 0)return Math.max(h,Math.min(o,Math.max(h,g)));let m=a.duration,L=Number.isFinite(m)&&m>0?m:o;return Math.max(h,Math.min(o,L))}return Math.max(0,Math.min(o,a.duration||0))},be=(o,u)=>{let p=x(u,u.targetLatency??3);if(p===void 0||!o.seekable?.length)return;let h=o.seekable.start(o.seekable.length-1);return Math.max(h,O(p))},Re=()=>{if(!a||!c||!r?.getState("live")||a.seeking||r.getState("seeking"))return!1;let o=N();if(!o)return!1;let u=be(a,o);return u===void 0||u-a.currentTime<=1?!1:(r.logger.info("Native live stall: nudging to the live edge",{from:Math.round(a.currentTime),to:Math.round(u)}),ce=!0,Oe=u,pe!==0&&(ye=u),a.currentTime=u,!0)},je=()=>{if(!a||!c||!r?.getState("live"))return;let o=a,u=["canplay","progress","durationchange"],p=()=>{for(let m of u)o.removeEventListener(m,h);o.removeEventListener("seeking",p)},h=()=>{if(o.seeking||r?.getState("seeking")){p();return}let m=N();if(!m||(p(),m.atEdge))return;let L=be(o,m);L!==void 0&&(ce=!0,Oe=L,pe!==0&&(ye=L),o.currentTime=L)};for(let m of u)o.addEventListener(m,h);o.addEventListener("seeking",p);let g=E;E=()=>{p(),g?.()},h()},En=()=>{a&&(a.poster=r?.getState("poster")||"")},wn=()=>{if(a)return a;let o=r?.container.querySelector("video");return o?(a=o,a):(a=document.createElement("video"),a.style.cssText="position:absolute;top:0;left:0;width:100%;height:100%;display:block;object-fit:contain;background:#000",a.preload="metadata",a.controls=!1,a.playsInline=!0,En(),r?.container.appendChild(a),a)},$e=o=>{ee?.(o??new Error("HLS load cancelled")),ee=null,d?.(),d=null,E?.(),E=null,v&&(clearTimeout(v),v=null),ln(),ce=!1,pr(),Ge?.(),s&&(s.destroy(),s=null)},sn=o=>{$e(o),l=null,c=!1,A=!0,K=0,W=0,V=0,G=0,y=!1,ge=!1,xe=0,de="none",Qe=!1,Te=!1,Me=0,_e=0,Ae=!1,ce=!1,Se=0,r?.setState("seeking",!1),k=null,z=null,B=null,Z=null,r&&Nt(r)},Sn=()=>{if(!a||!r)return;let o=r.getState("muted"),u=r.getState("volume");o!==void 0&&(a.muted=o),u!==void 0&&(a.volume=u)},Lt=async(o,u,p)=>{let h=p??a;if(h)try{await h.play()}catch(g){if(o!==b||!r)return;let m=g instanceof Error?g.message||g.name:String(g);if(r.logger.info(`${u}: resume refused; waiting for the viewer`,{reason:m}),h.paused){let L=()=>o!==b||!r||h!==a;if(r.setState("playing",!1),L()||(r.setState("paused",!0),L())||(r.setState("playbackState",Te?"paused":"ready"),L())||(r.setState("waiting",!1),L())||(r.setState("buffering",!1),L()))return;xt(!0),ft(!0)}}},Zn=(o,u,p,h)=>{o.done||o.session!==u||(u===b?p?o.reject(h):o.resolve(u):p&&!o.takenOver?o.reject(h):o.resolve(null))},er=(o,u,p)=>{p.then(()=>Zn(o,u,!1,void 0),h=>Zn(o,u,!0,h))},ci=o=>{let u=()=>{},p=()=>{},h=new Promise((m,L)=>{u=m,p=L}),g={session:o,takenOver:!1,done:!1,resolve:m=>{g.done=!0,$===g&&($=null),u(m)},reject:m=>{g.done=!0,$===g&&($=null),p(m)}};return $=g,{ticket:g,promise:h}},tr=o=>{let u=$;$=null,!(!u||u.done)&&(u.takenOver?u.resolve(null):u.reject(o))},nr=(o,u)=>{let p=$;!p||p.done||(p.session=o,p.takenOver=!0,er(p,o,u))},di=()=>{let o=hi();if(n.validatePlaylists!==!1){let u=i.getHlsConstructor();u&&u.DefaultConfig?.loader&&(o.pLoader=Ir(u))}return o},pi=()=>{let o={},u=(q,U)=>{U!==void 0&&(o[q]=U)},p=n.liveSyncDuration,h=n.liveSyncDurationCount,g=n.liveMaxLatencyDuration,m=n.liveMaxLatencyDurationCount,L=(p!==void 0||g!==void 0)&&(h!==void 0||m!==void 0),T=L&&p!==void 0,P=L&&!T;return L&&r?.logger.warn(`Ignoring ${T?"liveSyncDurationCount/liveMaxLatencyDurationCount":"liveSyncDuration/liveMaxLatencyDuration"}: hls.js rejects a config mixing seconds-based and count-based live latency options`),u("liveSyncDuration",P?void 0:p),u("liveSyncDurationCount",T?void 0:h),u("liveMaxLatencyDuration",P?void 0:g),u("liveMaxLatencyDurationCount",T?void 0:m),u("liveDurationInfinity",n.liveDurationInfinity),u("maxLiveSyncPlaybackRate",n.maxLiveSyncPlaybackRate??(n.lowLatencyMode===!0?cs:void 0)),o},hi=()=>({debug:n.debug,autoStartLoad:n.autoStartLoad,startPosition:n.startPosition,startLevel:-1,abrEwmaDefaultEstimate:Cr(n.initialBandwidthEstimate),lowLatencyMode:n.lowLatencyMode,maxBufferLength:n.maxBufferLength,maxMaxBufferLength:n.maxMaxBufferLength,backBufferLength:n.backBufferLength,enableWorker:n.enableWorker,capLevelToPlayerSize:n.capLevelToPlayerSize,fragLoadingMaxRetry:1,manifestLoadingMaxRetry:1,levelLoadingMaxRetry:1,fragLoadingRetryDelay:500,manifestLoadingRetryDelay:500,levelLoadingRetryDelay:500,...pi()}),an=o=>{let u=n.retryDelayMs??1e3,p=n.retryBackoffFactor??2;return u*Math.pow(p,o)*(.7+Math.random()*.3)},fi=["bufferAppendError","bufferAppendingError","bufferAddCodecError"],rr=o=>{if(o.response?.text===$n)return"PLAYLIST_INVALID";if(o.details==="bufferFullError")return"MEDIA_BUFFER_FULL";if(fi.includes(o.details))return"MEDIA_APPEND_ERROR";switch(o.type){case"network":return"MEDIA_NETWORK_ERROR";case"media":case"mux":return"MEDIA_DECODE_ERROR";default:return"PLAYBACK_FAILED"}},gi=(o,u)=>{let p=o.attempts??(o.type==="network"?K:o.type==="media"||o.type==="mux"?W:0),h={type:o.type,retriesExhausted:u,attempts:p};o.mediaErrorCode!==void 0&&(h.mediaErrorCode=o.mediaErrorCode),o.mediaErrorMessage!==void 0&&(h.mediaErrorMessage=o.mediaErrorMessage),o.timedOut&&(h.timedOut=!0),typeof o.response?.code=="number"&&o.response.code>0&&(h.httpStatus=o.response.code);let g=ne(o.url);return g&&(h.url=g),h},Ke=(o,u,p)=>{let h=b,g=p??(u?`HLS error: ${o.details} (max retries exceeded)`:`HLS error: ${o.details}`);r?.logger.error(g,{type:o.type,details:o.details}),r?.setState("playbackState","error"),r?.setState("buffering",!1);let m=gi(o,u);Pn(o)&&!ve?m.reconnecting=!0:Qe=!1,r?.emit("error",{code:rr(o),message:g,fatal:!0,timestamp:Date.now(),detail:m}),h===b&&Mn(o)},on=()=>{v&&(clearTimeout(v),v=null)},mi=o=>{if(!i.getHlsConstructor()||!s)return!1;if(o.fatal){let p=Date.now();if(p-G>ue?(V=1,G=p):V++,V>=H)return r?.logger.error(`Too many fatal errors (${V} in ${ue}ms), giving up`),on(),Ke(o,!0),$e(new Error(o.details)),!0;switch(r?.logger.error("Fatal HLS error",{type:o.type,details:o.details}),o.type){case"network":{let h=n.maxNetworkRetries??3;if(K>=h)return r?.logger.error(`Network error recovery failed after ${K} attempts`),on(),Ke(o,!0),!0;K++;let g=an(K-1);r?.logger.info(`Attempting network error recovery (attempt ${K}/${h}) in ${g}ms`),r?.emit("error:network",{error:new Error(o.details)}),v&&clearTimeout(v);let m=ds.includes(o.details),L=b;v=setTimeout(()=>{L!==b||!s||(m&&l?s.loadSource(l):s.startLoad())},g);break}case"media":case"mux":{let h=n.maxMediaRetries??2;if(W>=h)return r?.logger.error(`Media error recovery failed after ${W} attempts`),on(),Ke(o,!0),!0;W++;let g=an(W-1);r?.logger.info(`Attempting media error recovery (attempt ${W}/${h}) in ${g}ms`),r?.emit("error:media",{error:new Error(o.details)}),v&&clearTimeout(v);let m=b;v=setTimeout(()=>{m!==b||!s||s.recoverMediaError()},g);break}default:return on(),Ke(o,!1),!0}}return!1},ir=(o,u)=>{let p=o.type==="network",h=p?n.maxNetworkRetries??3:n.maxMediaRetries??2,g=p?K:W;if(!l||g>=h){Ke(o,g>=h);return}let m=u??a?.currentTime??0;p?K++:W++;let L=g+1,T=an(L-1);r?.logger.info(`Attempting native ${o.type} error recovery (attempt ${L}/${h}) in ${T}ms`),r?.emit(p?"error:network":"error:media",{error:new Error(o.details)}),v&&clearTimeout(v);let P=b;v=setTimeout(()=>{P===b&&vi(o,m)},T)},vi=async(o,u)=>{if(!l)return;let p=++b,h=l,g=r?.getState("live")??!1,m=r?.getState("paused")===!0;ge=!0,xe=p;try{if($e(new Error("HLS load cancelled: native error recovery")),r?.setState("playbackState","loading"),p!==b||(await Tt(h,!1,{phase:"recovery",attempt:K+W}),p!==b)||(g?je():a&&u>0&&(pe!==0&&(ye=u),a.currentTime=u),r?.setState("playbackState","ready"),p!==b)||(r?.setState("buffering",!1),p!==b))return;m||r?.getState("paused")===!0?(xt(!0),ft(!0)):(Te&&Ye(),await Lt(p,"Native error recovery"))}catch{if(p!==b)return;r?.logger.warn("Native error recovery attempt failed"),ir(o,u)}finally{xe===p&&(ge=!1)}},Tt=async(o,u=!1,p)=>{let h=b,g=kn(o,p);if(h!==b)throw new Error("HLS load cancelled");return Ln(o,u,g)},kn=(o,u)=>{let p=b,h=wn();c=!0;let g={videoEl:h,reloadInFlight:u!==void 0};return r&&(E=Un(h,r,N,I,{native:!0,reload:()=>{if(!u||!g.reloadInFlight)return null;let m=!y;return y=!0,{phase:u.phase,attempt:u.attempt,report:m}},onSeekingReconciled:()=>{pe!==0&&(ye=h.currentTime)}})),w?.beginSource(o),p===b&&w?.attach(h),g},Ln=(o,u,p,h=!1)=>{let g=b,{videoEl:m}=p;return de="loading",new Promise((L,T)=>{let P=!1,q=null,U=!1,j=null,C=()=>{U=!0,p.reloadInFlight=!1,ee===Y&&(ee=null),m.removeEventListener("loadedmetadata",ae),m.removeEventListener("error",te),q!==null&&(clearTimeout(q),q=null)},Y=re=>{U||(C(),T(re))};ee=Y;let ae=()=>{if(U)return;if(g!==b){C(),T(new Error("HLS load cancelled"));return}C(),de="loaded",he=!0,y=!1,u&&(K=0,W=0);let re=()=>{ir(Br(m.error,"playback"))};m.addEventListener("error",re);let He=()=>{(K>0||W>0)&&(r?.logger.debug("Native playback recovered, resetting retry budgets"),K=0,W=0)};m.addEventListener("playing",He);let gt=()=>{m.removeEventListener("error",re),m.removeEventListener("playing",He)},De=E;E=()=>{gt(),De?.()};let qe=()=>g===b&&m===a?!1:(T(new Error("HLS load cancelled")),!0);if(r?.setState("source",{src:o,type:"application/x-mpegURL"}),qe())return;let yi=Qe;Qe=!1,r?.emit("media:loaded",{src:o,type:"application/x-mpegURL",...yi?{reason:"native-pause-resume"}:{}}),!qe()&&(P&&h&&r?.getState("paused")!==!0&&Lt(g,"Native retry resume",m),L())},te=()=>{if(U)return;if(!u||g!==b){C(),T(new Error(m.error?.message||"Failed to load HLS source"));return}let re=Br(m.error,"initial");j=re;let He=re.type==="network",gt=He?n.maxNetworkRetries??3:n.maxMediaRetries??2,De=He?K:W;if(De>=gt){C(),r?.logger.error(`Native HLS load failed after ${De} ${re.type} retries`,{src:ne(o)}),Ke(re,!0),T(new Error(re.details));return}He?K++:W++;let qe=an(De);r?.logger.info(`Retrying native HLS load after ${re.type} error (attempt ${De+1}/${gt}) in ${qe}ms`),r?.emit(He?"error:network":"error:media",{error:new Error(re.details)}),v&&clearTimeout(v),v=setTimeout(()=>{v=null,!(U||g!==b)&&(P=!0,m.src=o,m.load())},qe)},oe=n.loadTimeoutMs??3e4;oe>0&&(q=setTimeout(()=>{if(U||g!==b)return;if(C(),!u){T(new Error(We));return}r?.logger.error(`Native HLS load timed out after ${oe}ms`,{src:ne(o)});let re=Kn(K+W);$e(),m.removeAttribute("src"),m.load(),j?.mediaErrorCode!==void 0&&(re.mediaErrorCode=j.mediaErrorCode),j?.mediaErrorMessage!==void 0&&(re.mediaErrorMessage=j.mediaErrorMessage),Ke(re,!1,We),T(new Error(We))},oe)),m.addEventListener("loadedmetadata",ae),m.addEventListener("error",te),m.src=o,m.load()})},Tn=async o=>{let u=b;if(await i.loadHlsJs(),u!==b)throw new Error("HLS load cancelled");let p=wn();if(c=!1,s=i.createHlsInstance(di()),r&&(E=Un(p,r,N,I,{onSeekingReconciled:()=>{pe!==0&&(ye=p.currentTime)}})),w?.beginSource(o),u!==b||!r)throw new Error("HLS load cancelled");return w?.attach(p),new Promise((h,g)=>{if(!s||!r){g(new Error("HLS not initialized"));return}let m=!1,L=null,T=()=>{L!==null&&(clearTimeout(L),L=null)},P=te=>{m||(m=!0,T(),g(te))};ee=P;let q=()=>{ee===P&&(ee=null)},U=()=>u===b&&r?!1:(m=!0,q(),T(),g(new Error("HLS load cancelled")),!0);d=Hr(s,r,{isSessionCurrent:()=>u===b,onManifestParsed:(te,oe)=>{if(u===b&&(w?.noteManifestParsed(oe),!U()&&(!p.seeking&&r?.getState("seeking")&&(r.setState("seeking",!1),pe!==0&&(ye=p.currentTime)),!m))){if(m=!0,q(),T(),he=!0,r?.setState("source",{src:o,type:"application/x-mpegURL"}),U()||(r?.emit("media:loaded",{src:o,type:"application/x-mpegURL"}),U()))return;h()}},onLevelSwitched:()=>{},onLevelDetails:te=>{u===b&&(k=te,N())},onPlaylistDetails:te=>{if(u!==b)return;let oe=te.fragmentStart??te.fragments?.[0]?.start??0;Z=Number.isFinite(oe)?oe:null},isLowLatencyRequested:()=>n.lowLatencyMode===!0,onError:te=>{if(u!==b)return;mi(te)&&!m&&(m=!0,q(),T(),g(new Error(te.details)))},onFragLoaded:()=>{u===b&&K>0&&(r?.logger.debug("Fragment loaded, resetting network retry budget"),K=0)},onFragBuffered:()=>{u===b&&W>0&&(r?.logger.debug("Fragment buffered, resetting media retry budget"),W=0)},getIsAutoQuality:()=>A});let j=s,C=(te,oe)=>{if(u!==b||s!==j||!r||oe?.fatal!==!1||oe.details!=="fragLoadError"&&oe.details!=="fragLoadTimeOut")return;let re=oe.frag?.type,He=oe.frag?.stats?.loading?.start,gt=oe.frag?.stats?.loading?.end,De=oe.frag?.stats?.loaded;if(re!=="main"&&re!=="audio"&&re!=="subtitle"||typeof He!="number"||!Number.isFinite(He)||gt!==0||typeof De!="number"||!Number.isFinite(De)||De<0)return;let qe=performance.now()-He;!Number.isFinite(qe)||qe<0||r.emit("media:segment",{kind:re,durationMs:qe,bytes:De,ok:!1})};j.on("hlsError",C);let Y=d;d=()=>{j.off("hlsError",C),Y?.()};let ae=n.loadTimeoutMs??3e4;ae>0&&(L=setTimeout(()=>{m||u!==b||(m=!0,q(),r?.logger.error(`HLS load timed out after ${ae}ms`,{src:ne(o)}),Ke(Kn(K),!1,We),u===b&&$e(),g(new Error(We)))},ae)),s.attachMedia(p),s.loadSource(o)})},dt=(o=!1)=>{o||(ht(),Me=0),M&&(clearTimeout(M),M=null),R=0,D=0,Q=0,we=null,ve=!1,fe=!1,y=!1},sr=()=>!(typeof document<"u"&&document.hidden||typeof navigator<"u"&&navigator.onLine===!1),xt=o=>{let u=o??r?.getState("paused")===!0,p=Date.now();u&&me===0?me=p:!u&&me!==0&&(ut+=p-me,me=0)},pt=()=>(xt(),ut+(me!==0?Date.now()-me:0)),ar=()=>{if(pe!==0)return;Me=0,_e=0,Ae=!1;let o=n.stallTimeoutMs??0;if(o<=0)return;pe=Date.now(),ke=pt(),ye=a?.currentTime??0,Le=setTimeout(Pt,o),Ve?.();let u=a;if(u){let p=()=>{ye=u.currentTime,_e=Date.now()};u.addEventListener("seeked",p),u.addEventListener("loadedmetadata",p),Ve=()=>{u.removeEventListener("seeked",p),u.removeEventListener("loadedmetadata",p)}}},ht=(o=!1)=>{Ve?.(),Ve=null,Le&&(clearTimeout(Le),Le=null),pe=0,_e=0,Ae=!1,o||(Me=0)},Pt=()=>{if(Le=null,!r||pe===0)return;let o=n.stallTimeoutMs??0;if(r.getState("paused")){let h=Date.now()-pe-(pt()-ke),g=Math.max(1e3,o-h);Le=setTimeout(Pt,g);return}if(!sr()){ht();return}if(a&&!fe&&!ge&&!M&&!a.seeking&&!r.getState("seeking")&&a.currentTime-ye>.5){r.logger.info("Stall ceiling found playback advancing; the stall is over"),ht(),Te&&!fe&&!M&&Ye();return}let u=Date.now()-pe-(pt()-ke);if(u<o){Le=setTimeout(Pt,o-u);return}if(u-o>Math.max(2*St,Or)){r.logger.info("Stall ceiling ran late; page was suspended, restarting the clock",{elapsedMs:Math.round(u)}),pe=Date.now(),ke=pt(),ye=a?.currentTime??0,_e=0,Ae=!1,Le=setTimeout(Pt,o);return}if(!fe&&!ge&&!M&&!Ae&&_e>0&&Date.now()-_e<Fr){Ae=!0;let h=Math.max(100,Fr-(Date.now()-_e));Le=setTimeout(Pt,h);return}r.logger.warn(`Playback stalled for ${Math.round(u/1e3)}s, giving up`),ln(),M&&(clearTimeout(M),M=null),b++,$e(new Error("HLS load cancelled: playback stalled")),fe=!1,ge=!1,xe=0,r.getState("seeking")&&r.setState("seeking",!1);let p=Math.max(Me,R);Me=p,ht(!0),ur(u,n.stallTimeoutMs??0,!0,p)},or=()=>{let o=s?.targetDuration??s?.levels?.[s?.currentLevel]?.details?.targetduration??0,u=Math.max(15,4*(o||0)||15);return{targetDuration:u,thresholdMs:u*1e3}},xn=(o=!1)=>{Fe=0,ze=!1,ce=!1,Oe=a?.currentTime??0,o||(Ce=0)},lr=o=>{if(!a||!r)return{countable:!1,stuckSeeking:!1};let u=Date.now(),p=u-lt,h=p>Math.max(2*St,Or);lt=u;let g=pt(),m=g-wt;if(wt=g,h)return r.logger.info("Stall check ran late; page was suspended, not stalled",{sinceLastCheckMs:Math.round(p)}),xn(),Se=0,Be=!1,{countable:!1,stuckSeeking:!1};if(r.getState("paused"))return ce&&!r.getState("seeking")&&!a.seeking&&(ce=!1),Oe=a.currentTime,Be=!1,Ce=0,{countable:!1,stuckSeeking:!1};let L=!!r.getState("seeking"),T=Te&&!r.getState("ended")&&sr(),P=!1;T&&L?(Ce===0&&(Ce=u),P=u-Ce>=o):Ce=0;let q=L&&!ce;if(!T)return xn(!0),Se=0,Be=!1,{countable:!1,stuckSeeking:!1};let U=Math.max(0,p-m);if(q&&!P)return Se>0&&(Se+=U),xn(!0),Be=!1,{countable:!1,stuckSeeking:!1};let j=a.currentTime-Oe,C=!P&&j>.5,Y=!1;return Be&&(Be=!1,!ce&&!C&&(Se<o&&(Fe=0,ze=!1),Y=!0)),ce&&!L&&(ce=!1),C?(Fe=0,ze=!1,ce=!1,Se=0,Oe=a.currentTime,ht(),{countable:!1,stuckSeeking:!1}):((Y||Se>0)&&(Se+=U),Fe+=U,{countable:!0,stuckSeeking:P})},Ye=(o=!1)=>{if(!a||Ue)return;Ze?.(),Ze=null,ce=ce&&!!(a.seeking||r?.getState("seeking")),Be=!1,o||(Oe=a.currentTime,Fe=0,ze=!1,Se=0,Ce=0,lt=Date.now(),wt=pt());let u=c&&r?.getState("live")===!0;ot=u;let{targetDuration:p,thresholdMs:h}=or(),g=u?ps:Math.min(h,3e4);St=g;let m=a,L=()=>{Oe=m.currentTime,Be=!0};m.addEventListener("seeked",L),Ze=()=>m.removeEventListener("seeked",L);let T=()=>{Ue=setTimeout(P,g)},P=()=>{if(!a||!r)return;let{countable:q,stuckSeeking:U}=lr(h);if(!q){T();return}let j=U?Date.now()-Ce:Fe,C=u?j>=h:j>h;if(U||C){r.logger.warn("Playback stall detected \u2014 no timeupdate progress",{elapsed:Math.round(j),currentTime:a.currentTime,targetDuration:Math.round(p)}),ar(),Ce=0,Fe=0,ze=!1,ce=!1,Se=0;let ae={type:"network",details:"Playback stalled \u2014 no data received",fatal:!0};ln(),Mn(ae);return}let Y=n.liveStallNudgeMs??hs;u&&Y>0&&!ze&&Fe>=Y&&Re()&&(ze=!0,ar()),T()};T()},ln=()=>{Ue&&(clearTimeout(Ue),Ue=null),Ze?.(),Ze=null,ot=!1},ur=(o,u,p=!1,h)=>{if(ve)return;ve=!0,Qe=!1;let g=h??R,m=we;r?.emit("error:reconnect-exhausted",{attempts:g,elapsedMs:o,windowMs:u}),r?.setState("playbackState","error"),r?.setState("buffering",!1),r?.emit("error",{code:p?"MEDIA_NETWORK_ERROR":m?rr(m):"PLAYBACK_FAILED",message:p?`Playback stalled for ${Math.round(o/1e3)}s and did not recover`:`HLS auto-reconnect gave up after ${g} attempts over ${Math.round(o/1e3)}s`,fatal:!0,timestamp:Date.now(),detail:{type:m?.type??(p?"network":"other"),retriesExhausted:!0,attempts:g,reconnectExhausted:!0,...p?{stalled:!0}:{}}})},cr=()=>{if(ve||M)return;let o=b,u=(r?.getState("live")??!1)&&Pe,p=n.reconnectWindowMs??3e5,h=u?1/0:p,g=Date.now()-D;if(g>h){r?.logger.warn(`Auto-reconnect window exhausted after ${R} attempts`),ur(g,h);return}if(u&&g>6e5&&(r?.emit("error:reconnecting",{attempt:R+1,delayMs:0,elapsedMs:g,windowMs:h,longOutage:!0}),o!==b))return;let L=n.reconnectBaseDelayMs??2e3,T=n.reconnectMaxDelayMs??3e4,P=Math.min(L*Math.pow(2,R),T),q=P>=T,U=u&&q?3e4:Math.round(P*(.7+Math.random()*.3));r?.logger.info(`Scheduling auto-reconnect attempt ${R+1} in ${U}ms`),r?.emit("error:reconnecting",{attempt:R+1,delayMs:U,elapsedMs:g,windowMs:h}),o===b&&(M=setTimeout(()=>{M=null,dr()},U))},Pn=o=>{if(n.autoReconnect===!1||!l)return!1;let u=(r?.getState("live")??!1)&&Pe,p=we?.timedOut===!0;return!u&&!he&&!o.timedOut&&!p?!1:o.type==="network"||o.type==="media"||o.type==="mux"},Mn=o=>{Pn(o)&&(D===0&&(D=Date.now(),Q=a?.currentTime??0,we=o),cr())},dr=async()=>{if(!r||!l)return;fe=!0;let o=++b,u=++kt,p=()=>o!==b;R++,pe!==0&&Me++;let h=l,g=r.getState("live"),m=c,L=de==="deferred"||de==="released",T=Q;r.logger.info(`Auto-reconnect attempt ${R}`,{src:ne(h)});try{if($e(new Error("HLS load cancelled: reconnecting")),K=0,W=0,V=0,G=0,l=h,r.setState("playbackState","loading"),p())return;if(m&&i.supportsNativeHLS()){if(r.getState("paused")&&(L||n.autoStartLoad===!1&&g)){if(!gr(h,()=>!p())||(r.setState("playbackState","ready"),p())||(de!=="loading"&&r.setState("buffering",!1),p())||(r.emit("error:recovered",{attempt:R,elapsedMs:Date.now()-D}),p()))return;r.logger.info("Auto-reconnect: viewer is paused; the next play loads the source"),dt();return}await Tt(h,!1,{phase:"reconnect",attempt:R})}else await Tn(h);if(o!==b||(g?je():a&&T>0&&(pe!==0&&(ye=T),a.currentTime=T),Sn(),r.setState("playbackState","ready"),p())||(r.setState("buffering",!1),p())||(r.emit("error:recovered",{attempt:R,elapsedMs:Date.now()-D}),p()))return;r.logger.info("Auto-reconnect succeeded"),dt(!0);let P=r.getState("paused");P||Ye(),P?(r.logger.info("Stream reconnected while paused; maintaining pause at live edge"),xt(!0),ft(!0)):await Lt(o,"Auto-reconnect resume")}catch{if(o!==b)return;r?.logger.warn(`Auto-reconnect attempt ${R} failed`),cr()}finally{u===kt&&(fe=!1)}},pr=()=>{f&&(clearTimeout(f),f=null)},hr=o=>{Ge?.();let u=a;if(!u)return;let p=b,h=++et,g=Object.prototype.hasOwnProperty.call(u,"play"),m=u.play,L=()=>r!==null&&p===b&&u===a&&h===et,T=()=>{Ge===T&&(Ge=null),u.play===P&&(g?u.play=m:delete u.play)},P=function(...q){return Ge!==T||!L()?m.apply(this,q):(T(),o(L),L()?m.apply(u,q):Promise.reject(new DOMException("HLS play cancelled: the source was replaced","AbortError")))};u.play=P,Ge=T},fr=(o,u,p,h)=>{if(!r||!p()||o!==l)return;let g=b,m=h??kn(o,u?{phase:"resume",attempt:1}:void 0);if(p()){if(!u){Ln(o,!0,m,!0).catch(()=>{});return}r.setState("playbackState","loading"),p()&&(r.setState("buffering",!0),p()&&Ln(o,!1,m).then(()=>{!r||!p()||(Sn(),je(),r.setState("playbackState","ready"),!(!r||!p())&&(r.setState("buffering",!1),!(!r||!p())&&r.getState("paused")&&ft(!0)))},L=>{if(g!==b||!r)return;let T=L instanceof Error?L.message:"Failed to load HLS source",P=T===We?Kn(0):{type:"network",details:T,fatal:!0};if(!Pn(P)){r.logger.warn("Native live resume failed and auto-reconnect is off",{message:T}),$e(),a?.removeAttribute("src"),a?.load(),Ke(P,!1,T===We?We:void 0);return}r.logger.warn("Native live resume failed; handing off to auto-reconnect",{message:T}),Mn(P)}))}},gr=(o,u)=>{let p=a;if(!p||!r)return!1;let h=et,g=()=>r!==null&&p===a&&h===et&&u();if($e(new Error("HLS load cancelled: native source released")),!g()||(p.removeAttribute("src"),p.load(),!g())||!p.seeking&&r.getState("seeking")&&(r.setState("seeking",!1),!g()))return!1;ht(),Te=!1;let m=he;return de=m?"released":"deferred",hr(L=>fr(o,m,L)),!0},Cn=o=>{let u=b,p=wn();if(p.preload="none",p.getAttribute("src")!==null&&(p.removeAttribute("src"),p.load(),u!==b||!r))return Promise.reject(new Error("HLS load cancelled"));let h=kn(o);return u!==b||!r?Promise.reject(new Error("HLS load cancelled")):(de="deferred",hr(g=>fr(o,!1,g,h)),Promise.resolve())},ft=o=>{pr();let u=n.nativePauseReleaseMs??0;if(!o||u<=0||!c||de!=="loaded"||!r?.getState("live"))return;let p=b;f=setTimeout(()=>{f=null,!(p!==b||!c||de!=="loaded")&&(!r?.getState("paused")||!r.getState("live")||!l||(r.logger.info("Native live source paused; releasing it",{afterMs:u}),Qe=!0,gr(l,()=>p===b)))},u)};return{id:"hls-provider",name:e.name,version:Nr,type:"provider",description:e.description,canPlay(o){let u=o.toLowerCase();return!!(u.split("?")[0].split("#")[0].endsWith(".m3u8")||u.includes("application/x-mpegurl")||u.includes("application/vnd.apple.mpegurl"))},async init(o){r=o,r.logger.info(`HLS plugin${e.logSuffix} initialized`),w=Dr(r);let u=r.on("playback:play",async()=>{let C=a;if(!C||!C.paused)return;let Y=b,ae=++rn;try{I.corePlayRequested=!0,await C.play()}catch(te){if(ae===rn&&I.corePlayRequested&&(I.corePlayRequested=!1),Y!==b||C!==a)return;te?.name==="NotAllowedError"?(r?.logger.info("Play blocked by the autoplay policy; waiting for the viewer"),r?.emit("playback:blocked",{reason:"autoplay",name:"NotAllowedError"})):r?.logger.warn("Play failed",te)}}),p=r.on("playback:pause",()=>{if(a){if(a.paused){I.corePlayRequested&&(I.corePlayRequested=!1,a.pause());return}I.corePauseRequested=!0,I.corePlayRequested=!1,a.pause()}}),h=r.on("playback:seeking",({time:C})=>{a&&Number.isFinite(C)&&(ce=!1,a.currentTime=O(C))}),g=r.on("volume:change",({volume:C})=>{a&&(a.volume=C)}),m=r.on("volume:mute",({muted:C})=>{a&&(a.muted=C)}),L=r.on("playback:ratechange",({rate:C})=>{a&&(a.playbackRate=C)}),T=r.on("quality:select",({quality:C,auto:Y})=>{if(!s||c){r?.logger.warn("Quality selection not available");return}if(Y||C==="auto")A=!0,s.currentLevel=-1,r?.logger.debug("Quality: auto selection enabled"),r?.setState("currentQuality",{id:"auto",label:"Auto",width:0,height:0,bitrate:0,active:!0});else{A=!1;let ae=parseInt(C.replace("level-",""),10);if(!isNaN(ae)&&ae>=0&&ae<s.levels.length){s.nextLevel=ae,r?.logger.debug(`Quality: queued switch to level ${ae}`);let te=s.levels[ae];if(te){let oe=st(te);r?.setState("currentQuality",{id:`level-${ae}`,label:`${oe}...`,width:te.width,height:te.height,bitrate:te.bitrate,active:!1})}}}}),P=r.on("track:audio",({trackId:C})=>{if(!s||c){r?.logger.warn("Audio track selection not available");return}let Y=Rr(C),ae=s.audioTracks??[];if(Y<0||Y>=ae.length){r?.logger.warn("Ignoring unknown audio track selection",{trackId:C});return}s.audioTrack=Y,r?.logger.debug(`Audio: queued switch to track ${Y}`)});typeof window<"u"&&(se=()=>{(M!==null||D>0||fe||R>0&&!ve)&&(M&&(r?.logger.info("Browser back online, reconnecting immediately"),clearTimeout(M),M=null),dr())},window.addEventListener("online",se));let q=r.subscribeToState(C=>{C.key==="poster"&&En()}),U=r.subscribeToState(C=>{if(C.key==="live"&&(Pe=!0,c&&Ue&&(C.value===!0&&!ot||C.value===!1&&ot))){let{thresholdMs:Y}=or();lr(Y),ln(),Ye(!0)}});r.onDestroy(()=>{u(),p(),h(),g(),m(),L(),T(),P(),q(),U()});let j=r.subscribeToState(C=>{C.key==="playing"&&C.value&&(Te=!0,ct=!0,Ye()),C.key==="waiting"&&!C.value&&Te&&!fe&&!M&&Ye(),C.key==="paused"&&(xt(!!C.value),C.value||(ct=!0),ft(!!C.value))});r.onDestroy(j)},async destroy(){r?.logger.info(`HLS plugin${e.logSuffix} destroying`),b++,dt(),se&&typeof window<"u"&&(window.removeEventListener("online",se),se=null);let o=new Error("HLS load cancelled: player destroyed");tr(o),sn(o),w?.destroy(),w=null,a?.parentNode&&a.parentNode.removeChild(a),a=null,r=null},async loadSource(o){if(!r)throw new Error("Plugin not initialized");r.logger.info(`Loading HLS source${e.logSuffix}`,{src:ne(o)});let u=++b;dt(),he=!1,ct=!1,Pe=!1,r.setState("live",!1);let p=new Error("HLS load cancelled: superseded by a new load");if(tr(p),sn(p),l=o,I.corePlayRequested=!1,I.corePauseRequested=!1,En(),r.setState("playbackState","loading"),u!==b||!r)throw new Error("HLS load cancelled");if(r.setState("buffering",!0),u!==b||!r)throw new Error("HLS load cancelled");let h=!!r.getState("airplayActive")&&i.supportsNativeHLS(),g=!h&&i.isHlsJsSupported(),m=!h&&!g&&i.supportsNativeHLS();if(!h&&!g&&!m){let U=i.describeSupport(),j=`HLS playback not supported in this browser (${ls(U)})`;throw r.setState("playbackState","error"),r.setState("buffering",!1),r.emit("error",{code:"SOURCE_NOT_SUPPORTED",message:j,fatal:!0,timestamp:Date.now(),context:{probes:U}}),new Error(j)}let{ticket:L,promise:T}=ci(u),P;h?(r.logger.info("Using native HLS (AirPlay active)"),P=n.autoStartLoad===!1?Cn(o):Tt(o,!0)):g?(r.logger.info(`Using ${e.engineLabel} for HLS playback`),P=Tn(o)):(r.logger.info("Using native HLS playback (hls.js not supported)"),P=n.autoStartLoad===!1?Cn(o):Tt(o,!0)),er(L,u,P);let q=await T;q===null||q!==b||!r||(Sn(),r.setState("playbackState","ready"),!(q!==b||!r)&&r.setState("buffering",!1))},getCurrentLevel(){return c||!s?-1:s.currentLevel},setLevel(o){if(c||!s){r?.logger.warn("Quality selection not available in native HLS mode");return}s.currentLevel=o},getLevels(){return c||!s?[]:Mr(s.levels,s.currentLevel)},getHlsInstance(){return s},isNativeHLS(){return c},getLiveInfo(){if(!(r?.getState("live")||!1))return null;let u=N();if(c){let h=u?.targetLatency??3;return{isLive:!0,latency:u?.latency??0,targetLatency:h,drift:0,liveSyncPosition:x(u,h),lowLatency:u?.lowLatency??!1}}if(!s)return null;let p=s.targetLatency||u?.targetLatency||3;return{isLive:!0,latency:s.latency||0,targetLatency:p,drift:s.drift||0,liveSyncPosition:x(u,p),lowLatency:u?.lowLatency??!1}},async switchToNative(){if(c){r?.logger.debug("Already using native HLS");return}if(!i.supportsNativeHLS()){r?.logger.warn("Native HLS not supported in this browser");return}if(!l){r?.logger.warn("No source loaded");return}r?.logger.info("Switching to native HLS for AirPlay");let o=r?.getState("playing")||!1,u=a?.currentTime||0,p=l,h=B,g=$!==null,m=++b;dt(),sn(new Error("HLS load cancelled: switching to native HLS")),l=p,B=h;let L=n.autoStartLoad===!1&&!o&&!ct&&r?.getState("paused")!==!1,T=L?Cn(p):Tt(p,g,g?void 0:{phase:"switch",attempt:1});m===b&&nr(m,T),await T,m===b&&(!L&&a&&u>0&&(a.currentTime=u),!L&&r?.getState("paused")&&ft(!0),o&&a&&(Te=!0,Ye(),await Lt(m,"Switch to native resume")),r?.logger.info("Switched to native HLS"))},async switchToHlsJs(){if(!c){r?.logger.debug("Already using hls.js");return}if(!i.isHlsJsSupported()){r?.logger.warn("hls.js not supported in this browser");return}if(!l){r?.logger.warn("No source loaded");return}r?.logger.info("Switching back to hls.js");let o=r?.getState("playing")||!1,u=a?.currentTime||0,p=l,h=B,g=++b;dt(),sn(new Error("HLS load cancelled: switching to hls.js")),l=p,B=h;let m=Tn(p);g===b&&nr(g,m),await m,g===b&&(a&&u>0&&(a.currentTime=u),o&&a&&(Te=!0,Ye(),await Lt(g,"Switch to hls.js resume")),r?.logger.info("Switched to hls.js"))},getPlaylistStart(){return c?null:Z},getDiagnostics(){let o=c?"native":s?"hls.js":null,u=null,p=null;if(s&&typeof s.currentLevel=="number"&&(u=s.currentLevel,s.levels&&u>=0&&s.levels[u])){let P=s.levels[u];p={},typeof P.bitrate=="number"&&Number.isFinite(P.bitrate)&&(p.bitrate=P.bitrate),typeof P.width=="number"&&Number.isFinite(P.width)&&(p.width=P.width),typeof P.height=="number"&&Number.isFinite(P.height)&&(p.height=P.height)}let h=null;if(s&&typeof s.bandwidthEstimate=="number"&&Number.isFinite(s.bandwidthEstimate))h=Math.round(s.bandwidthEstimate);else if(r){let P=r.getState("bandwidth");typeof P=="number"&&Number.isFinite(P)&&P>0&&(h=Math.round(P))}let g=r?!!r.getState("live"):!1,m=r?!!r.getState("lowLatencyMode"):!1,L=P=>{if(!P)return[];let q=[],U=Math.min(P.length,32);for(let j=0;j<U;j++)try{let C=P.start(j),Y=P.end(j);Number.isFinite(C)&&Number.isFinite(Y)&&q.push({start:C,end:Y})}catch{}return q},T=a??r?.container?.querySelector("video");return{engine:o,selectedLevel:u,quality:p,bandwidthEstimate:h,live:g,lowLatency:m,retryCount:(K||0)+(W||0),networkRetryCount:K||0,mediaRetryCount:W||0,reconnectAttempts:Math.max(R||0,Me||0),isReconnecting:!!fe,readyState:T?T.readyState:null,networkState:T?T.networkState:null,buffered:L(T?T.buffered:null),seekable:L(T?T.seekable:null)}}}}function Ur(i){return Vr(Fn,{name:"HLS Provider",description:"HLS playback provider using hls.js",logSuffix:"",engineLabel:"hls.js"},i)}var zr=typeof __PKG_VERSION__<"u"?__PKG_VERSION__:"0.0.0-dev";var fs=["mp4","webm","mov","mkv","ogv","m4v"],$r=["mp3","wav","ogg","flac","aac","m4a","opus","weba"],gs=[...fs,...$r],gn={ABORTED:1,NETWORK:2,DECODE:3,SRC_NOT_SUPPORTED:4},ms={mp4:"video/mp4",m4v:"video/mp4",webm:"video/webm",mov:"video/quicktime",mkv:"video/x-matroska",ogv:"video/ogg",mp3:"audio/mpeg",wav:"audio/wav",ogg:"audio/ogg",flac:"audio/flac",aac:"audio/aac",m4a:"audio/mp4",opus:"audio/opus",weba:"audio/webm"};function Kr(i){let e=i?.preload??"metadata",t=i?.loadTimeoutMs??3e4,n=null,r=null,s=null,a=null,c=!1,l=!1,d=!1,E=0,A=null,I=!1,w=v=>{try{return new URL(v,window.location.href).pathname.split(".").pop()?.toLowerCase()??""}catch{return(v.split(".").pop()?.toLowerCase()??"").split("?")[0]??""}},k=v=>ms[v]||"video/mp4",z=v=>$r.includes(v),B=v=>{let H=(v.startsWith("audio/")?document.createElement("audio"):document.createElement("video")).canPlayType(v);return H==="probably"||H==="maybe"},Z=()=>{if(r){if(c){r.poster="";return}r.poster=n?.getState("poster")||""}},b=()=>{if(r)return r;let v=n?.container.querySelector("video");return v?(r=v,r):(r=document.createElement("video"),r.style.cssText="position:absolute;top:0;left:0;width:100%;height:100%;display:block;object-fit:contain;background:#000",r.preload=e,r.controls=!1,r.playsInline=!0,Z(),n?.container.appendChild(r),r)},$=v=>{switch(v?.code){case gn.ABORTED:return{code:"PLAYBACK_FAILED",message:"Playback aborted"};case gn.NETWORK:return{code:"MEDIA_NETWORK_ERROR",message:"Network error"};case gn.DECODE:return{code:"MEDIA_DECODE_ERROR",message:"Decode error - format may not be supported"};case gn.SRC_NOT_SUPPORTED:return I?{code:"MEDIA_NETWORK_ERROR",message:"Network error"}:{code:"SOURCE_LOAD_FAILED",message:"Format not supported"};default:return{code:"PLAYBACK_FAILED",message:"Unknown video error"}}},ee=v=>{let V=[],G=E,H=(M,R)=>{let D=Q=>{G===E&&R(Q)};v.addEventListener(M,D),V.push([M,D])},ue=()=>{v.ended||!n?.getState("ended")||(n?.setState("ended",!1),n?.setState("playbackState",v.paused?"paused":"playing"))};H("play",()=>{n?.setState("paused",!1),ue()}),H("playing",()=>{n?.setState("playing",!0),n?.setState("paused",!1),n?.setState("playbackState","playing"),ue(),d=!1,l?l=!1:n?.emit("playback:play",void 0)}),H("pause",()=>{l=!1,n?.setState("playing",!1),n?.setState("paused",!0),n?.setState("playbackState","paused"),d?d=!1:n?.emit("playback:pause",void 0)}),H("ended",()=>{n?.setState("playing",!1),n?.setState("ended",!0),n?.setState("playbackState","ended"),n?.emit("playback:ended",void 0)}),H("timeupdate",()=>{n?.setState("currentTime",v.currentTime),n?.emit("playback:timeupdate",{currentTime:v.currentTime})}),H("durationchange",()=>{n?.setState("duration",v.duration||0)}),H("loadedmetadata",()=>{n?.setState("duration",v.duration||0),n?.emit("media:loadedmetadata",{duration:v.duration||0})}),H("canplay",()=>{n?.setState("buffering",!1),n?.emit("media:canplay",void 0)}),H("canplaythrough",()=>{n?.emit("media:canplaythrough",void 0)}),H("waiting",()=>{n?.setState("buffering",!0),n?.emit("media:waiting",void 0)}),H("progress",()=>{if(v.buffered.length>0){let M=v.buffered.end(v.buffered.length-1),R=v.duration||0,D=R>0?M/R:0;n?.setState("bufferedAmount",D),n?.emit("media:progress",{buffered:D})}}),H("seeking",()=>{n?.setState("currentTime",v.currentTime),n?.setState("seeking",!0),ue()}),H("seeked",()=>{n?.setState("seeking",!1),n?.emit("playback:seeked",{time:v.currentTime})}),H("volumechange",()=>{n?.setState("volume",v.volume),n?.setState("muted",v.muted),n?.emit("volume:change",{volume:v.volume,muted:v.muted})}),H("ratechange",()=>{n?.setState("playbackRate",v.playbackRate),n?.emit("playback:ratechange",{rate:v.playbackRate})}),H("stalled",()=>{n?.setState("buffering",!0),n?.emit("media:stalled",void 0),n?.logger.warn("Media stalled - network may be slow")}),H("suspend",()=>{n?.emit("media:suspend",void 0)}),H("abort",()=>{n?.emit("media:abort",void 0)}),H("error",()=>{let M=v.error,{code:R,message:D}=$(M);n?.logger.error("Video error",{mediaErrorCode:M?.code,code:R,message:D}),n?.setState("playbackState","error"),n?.setState("buffering",!1);let Q={networkState:v.networkState,readyState:v.readyState};typeof M?.code=="number"&&(Q.mediaErrorCode=M.code),n?.emit("error",{code:R,message:D,fatal:!0,timestamp:Date.now(),detail:Q})}),H("enterpictureinpicture",()=>{n?.setState("pip",!0),n?.logger.debug("PiP: entered (standard)")}),H("leavepictureinpicture",()=>{n?.setState("pip",!1),n?.logger.debug("PiP: exited (standard)"),(!v.paused||n?.getState("playing"))&&v.play().catch(()=>{})});let he=v;if("webkitPresentationMode"in v){let M=he.webkitPresentationMode;H("webkitpresentationmodechanged",()=>{let R=he.webkitPresentationMode,D=M==="picture-in-picture"&&R==="inline";M=R,n?.setState("pip",R==="picture-in-picture"),n?.logger.debug(`PiP: mode changed to ${R} (webkit)`),D&&v.paused&&v.play().catch(()=>{})})}return()=>{V.forEach(([M,R])=>{v.removeEventListener(M,R)})}},K=()=>{s?.(),s=null,l=!1,d=!1,r&&(r.pause(),r.removeAttribute("src"),r.load())};return{id:"native-provider",name:"Native Media Provider",version:zr,type:"provider",description:"Native HTML5 playback for video (MP4, WebM, MOV) and audio (MP3, WAV, FLAC, AAC)",canPlay(v){let V=w(v);if(!gs.includes(V))return!1;let G=k(V);return B(G)},async init(v){n=v,n.logger.info("Native video plugin initialized");let V=n.on("playback:play",async()=>{if(!n?.getState("chromecastActive")&&r&&r.paused)try{l=!0,await r.play()}catch(D){l=!1,n?.logger.error("Play failed",D)}}),G=n.on("playback:pause",()=>{if(!n?.getState("chromecastActive")&&r){if(r.paused){l&&(l=!1,r.pause());return}d=!0,l=!1,r.pause()}}),H=n.on("playback:seeking",({time:D})=>{if(n?.getState("chromecastActive")||!r||!Number.isFinite(D))return;let Q=Math.max(0,Math.min(D,r.duration||0));r.currentTime=Q}),ue=n.on("volume:change",({volume:D,muted:Q})=>{r&&(r.volume=D,r.muted=Q)}),he=n.on("volume:mute",({muted:D})=>{r&&(r.muted=D)}),M=n.on("playback:ratechange",({rate:D})=>{r&&(r.playbackRate=D)}),R=n.subscribeToState(D=>{D.key==="poster"&&Z()});n.onDestroy(()=>{V(),G(),H(),ue(),he(),M(),R()})},async destroy(){n?.logger.info("Native video plugin destroying"),E++;let v=A;A=null,v?.(new Error("Player destroyed during load")),K(),r?.parentNode&&r.parentNode.removeChild(r),r=null,n=null,a=null,c=!1,I=!1},async loadSource(v){if(!n)throw new Error("Plugin not initialized");let V=w(v),G=k(V),H=z(V);c=H,n.logger.info("Loading native media source",{src:ne(v),mimeType:G,isAudio:H});let ue=++E,he=A;if(A=null,he?.(new Error("Load superseded by a newer source")),I=!1,K(),n.setState("playbackState","loading"),n.setState("buffering",!0),n.setState("mediaType",H?"audio":"video"),H){let R=n.getState("title");if(!R||R===a)try{let Q=new URL(v,window.location.href).pathname.split("/").pop()||"Audio",se=decodeURIComponent(Q.replace(/\.[^.]+$/,"").replace(/[-_]/g," "));a=se,n.setState("title",se)}catch{a="Audio",n.setState("title","Audio")}}n.setState("qualities",[]),n.setState("currentQuality",null);let M=b();return M.style.display=H?"none":"block",Z(),s=ee(M),new Promise((R,D)=>{let Q=null,se=()=>{M.removeEventListener("loadedmetadata",ve),M.removeEventListener("error",fe),Q!==null&&(clearTimeout(Q),Q=null),A===we&&(A=null)},we=ge=>{se(),D(ge)};A=we;let ve=()=>{if(ue!==E)return;se(),I=!0;let ge=n?.getState("muted"),xe=n?.getState("volume");ge!==void 0&&(M.muted=ge),xe!==void 0&&(M.volume=xe),n?.setState("source",{src:v,type:G}),n?.setState("playbackState","ready"),n?.setState("buffering",!1),n?.emit("media:loaded",{src:v,type:G}),R()},fe=()=>{if(ue!==E)return;se();let ge=M.error;D(new Error(ge?.message||"Failed to load video source"))};t>0&&(Q=setTimeout(()=>{ue===E&&(se(),n?.setState("playbackState","error"),n?.setState("buffering",!1),D(new Error("Video took too long to load (network timeout)")))},t)),M.addEventListener("loadedmetadata",ve),M.addEventListener("error",fe),M.src=v,M.load()})},getDiagnostics(){let v=r??n?.container?.querySelector("video"),V=H=>{if(!H)return[];let ue=[],he=Math.min(H.length,32);for(let M=0;M<he;M++)try{let R=H.start(M),D=H.end(M);Number.isFinite(R)&&Number.isFinite(D)&&ue.push({start:R,end:D})}catch{}return ue},G=null;return v&&v.videoWidth>0&&v.videoHeight>0&&(G={width:v.videoWidth,height:v.videoHeight}),{readyState:v?v.readyState:null,networkState:v?v.networkState:null,dimensions:G,buffered:V(v?v.buffered:null),seekable:V(v?v.seekable:null)}}}}var qr={"bandwidth-indicator":{rank:0,exit:"hide"},"skip-backward":{rank:1,exit:"overflow"},"skip-forward":{rank:1,exit:"overflow"},pip:{rank:2,exit:"overflow"},"keyboard-help":{rank:3,exit:"overflow"},chromecast:{rank:4,exit:"overflow"},airplay:{rank:4,exit:"overflow"},volume:{rank:5,exit:"overflow"},captions:{rank:6,exit:"overflow"},quality:{rank:6,exit:"hide"},time:{rank:7,exit:"hide"},play:{rank:"never",exit:"overflow"},"live-indicator":{rank:"never",exit:"overflow"},settings:{rank:"never",exit:"overflow"},fullscreen:{rank:"never",exit:"overflow"},spacer:{rank:"never",exit:"overflow"}};function mn(i,e){return i.map(t=>{let n=qr[t],r=e?.[t]??n?.rank??3;return{id:t,rank:r,exit:n?.exit??"overflow"}})}function qn(i,e){if(!i.includes("quality")||i.includes("settings"))return;let[t]=mn(["quality"],e);if(t.rank!=="never")throw new Error(`uiPlugin: a layout with "quality" needs "settings" as well. The quality control hides when the bar does not fit, and the settings menu is where its Quality row lives. Add "settings" to controls, pin quality with priority: { quality: 'never' }, or set responsive: false.`)}function vs(i,e,t,n){let r=i.reduce((c,l)=>c+l,0),s=e*Math.max(0,i.length-1),a=n?t+e:0;return r+s+a}function Wn(i,e,t,n){let r=i.map(d=>d.id);if(e<=0)return{inBar:r,overflow:[],hidden:[]};let a=[...i.filter(d=>d.visible&&d.width>0)],c=new Set,l=new Set;for(;vs(a.map(d=>d.width),t,n,c.size>0)>e;){let d=-1;for(let A=0;A<a.length;A++){let I=a[A];I.rank!=="never"&&(d===-1||I.rank<=a[d].rank)&&(d=A)}if(d===-1)break;let[E]=a.splice(d,1);(E.exit==="hide"?l:c).add(E.id)}return{inBar:r.filter(d=>!c.has(d)&&!l.has(d)),overflow:r.filter(d=>c.has(d)),hidden:r.filter(d=>l.has(d))}}var Gn=`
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
`;var _={play:`<svg viewBox="0 0 24 24" fill="currentColor"><path d="${It.play}"/></svg>`,pause:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z"/></svg>',replay:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/></svg>',volumeHigh:`<svg viewBox="0 0 24 24" fill="currentColor"><path d="${It.volumeHigh}"/></svg>`,volumeLow:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/></svg>',volumeMute:`<svg viewBox="0 0 24 24" fill="currentColor"><path d="${It.volumeMuted}"/></svg>`,fullscreen:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>',exitFullscreen:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"/></svg>',pip:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 7h-8v6h8V7zm2-4H3c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H3V5h18v14z"/></svg>',exitPip:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 3H3c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H3V5h18v14zM9 9h6v2H9z"/></svg>',settings:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.14 12.94c.04-.31.06-.63.06-.94 0-.31-.02-.63-.06-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/></svg>',chromecast:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M1 18v3h3c0-1.66-1.34-3-3-3zm0-4v2c2.76 0 5 2.24 5 5h2c0-3.87-3.13-7-7-7zm0-4v2c4.97 0 9 4.03 9 9h2c0-6.08-4.93-11-11-11zm20-7H3c-1.1 0-2 .9-2 2v3h2V5h18v14h-7v2h7c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z"/></svg>',chromecastConnected:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M1 18v3h3c0-1.66-1.34-3-3-3zm0-4v2c2.76 0 5 2.24 5 5h2c0-3.87-3.13-7-7-7zm18-7H5v1.63c3.96 1.28 7.09 4.41 8.37 8.37H19V7zM1 10v2c4.97 0 9 4.03 9 9h2c0-6.08-4.93-11-11-11zm20-7H3c-1.1 0-2 .9-2 2v3h2V5h18v14h-7v2h7c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z"/></svg>',airplay:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 22h12l-6-6-6 6zM21 3H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h4v-2H3V5h18v12h-4v2h4c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z"/></svg>',captions:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 4H5c-1.11 0-2 .9-2 2v12c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm-8 7H9.5v-.5h-2v3h2V13H11v1c0 .55-.45 1-1 1H7c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1h3c.55 0 1 .45 1 1v1zm7 0h-1.5v-.5h-2v3h2V13H18v1c0 .55-.45 1-1 1h-3c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1h3c.55 0 1 .45 1 1v1z"/></svg>',captionsOff:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.5 5.5v13h-15v-13h15zM19 4H5c-1.11 0-2 .9-2 2v12c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2z"/></svg>',checkmark:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>',chevronUp:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 8l-6 6 1.41 1.41L12 10.83l4.59 4.58L18 14z"/></svg>',more:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>',chevronDown:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.59 8.59L12 13.17 7.41 8.59 6 10l6 6 6-6z"/></svg>',close:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>',keyboardHelp:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H8c0-2.21 1.79-4 4-4s4 1.79 4 4c0 .88-.36 1.68-.93 2.25z"/></svg>',spinner:'<svg viewBox="0 0 24 24" fill="currentColor" class="sp-spin"><path d="M12 4V2A10 10 0 0 0 2 12h2a8 8 0 0 1 8-8z"/></svg>',skipForward:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z"/></svg>',skipBack:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11 18V6l-8.5 6 8.5 6zm.5-6l8.5 6V6l-8.5 6z"/></svg>',forward10:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M18 13c0 3.31-2.69 6-6 6s-6-2.69-6-6 2.69-6 6-6v4l5-5-5-5v4c-4.42 0-8 3.58-8 8s3.58 8 8 8 8-3.58 8-8h-2z"/><path d="M10.9 16V11.73l-.72.36-.48-.86 1.48-.73h.85V16h-1.13zm2.77-2.14c0-.66.13-1.2.38-1.6.26-.41.66-.62 1.2-.62.55 0 .95.21 1.21.62.25.4.38.94.38 1.6 0 .67-.13 1.2-.38 1.61-.26.41-.66.61-1.21.61-.54 0-.94-.2-1.2-.61-.25-.41-.38-.94-.38-1.61zm1.12 0c0 .45.05.79.15 1.03.1.23.26.35.48.35s.38-.12.49-.35c.1-.24.15-.58.15-1.03s-.05-.78-.15-1.02c-.11-.23-.27-.35-.49-.35s-.38.12-.48.35c-.1.24-.15.57-.15 1.02z"/></svg>',replay10:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/><path d="M10.9 16V11.73l-.72.36-.48-.86 1.48-.73h.85V16h-1.13zm2.77-2.14c0-.66.13-1.2.38-1.6.26-.41.66-.62 1.2-.62.55 0 .95.21 1.21.62.25.4.38.94.38 1.6 0 .67-.13 1.2-.38 1.61-.26.41-.66.61-1.21.61-.54 0-.94-.2-1.2-.61-.25-.41-.38-.94-.38-1.61zm1.12 0c0 .45.05.79.15 1.03.1.23.26.35.48.35s.38-.12.49-.35c.1-.24.15-.58.15-1.03s-.05-.78-.15-1.02c-.11-.23-.27-.35-.49-.35s-.38.12-.48.35c-.1.24-.15.57-.15 1.02z"/></svg>',error:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg>'};function S(i,e,t){let n=document.createElement(i);if(e)for(let[r,s]of Object.entries(e))r==="className"?n.className=s:n.setAttribute(r,s);if(t)for(let r of t)typeof r=="string"?n.appendChild(document.createTextNode(r)):n.appendChild(r);return n}function ie(i,e,t){let n=S("button",{className:`sp-control ${i}`,"aria-label":e,type:"button"});return le(n,t),n}function X(i){return i.querySelector("video")}function Ft(i){for(;i.firstChild;)i.removeChild(i.firstChild)}var Wr=new WeakMap;function le(i,e){return Wr.get(i)===e?!1:(i.innerHTML=e,Wr.set(i,e),!0)}function J(i,e,t){return i.getAttribute(e)===t?!1:(i.setAttribute(e,t),!0)}function vn(i,e){if(e.duration===1/0){let s=i.getState("source");return s&&i.emit("media:load-request",{src:s.src,autoplay:!0}),null}let t=i.getPlugin("hls-provider")?.getPlaylistStart?.(),n=e.seekable,r=typeof t=="number"&&Number.isFinite(t)&&t>=0&&t<e.duration?t:n&&n.length>0?n.start(0):0;return e.currentTime=r,r}var Bt=class{constructor(e){this.clickHandler=()=>{this.toggle()};this.api=e,this.el=ie("sp-play","Play",_.play),this.el.addEventListener("click",this.clickHandler)}render(){return this.el}update(){let e=this.api.getState("playing"),t=this.api.getState("ended"),n,r;t?(n=_.replay,r="Replay"):e?(n=_.pause,r="Pause"):(n=_.play,r="Play"),le(this.el,n),J(this.el,"aria-label",r)}toggle(){let e=X(this.api.container);if(!e)return;if(this.api.getState("ended")){let n=vn(this.api,e);if(n===null)return;this.api.emit("playback:seeking",{time:n}),e.play().catch(()=>{})}else e.paused?e.play().catch(()=>{}):e.pause()}destroy(){this.el.removeEventListener("click",this.clickHandler),this.el.remove()}};var Vt=class{constructor(e,t){this.hasStarted=!1;this.lastSource=void 0;this.clickHandler=()=>{this.start()};this.api=e,this.hasOverlayProbe=typeof t=="function",this.isOverlayVisible=t??(()=>!1);let n=document.createElement("button");n.className="sp-big-play",n.setAttribute("type","button"),n.setAttribute("aria-label","Play"),le(n,_.play),n.addEventListener("click",this.clickHandler),this.el=n}render(){return this.el}update(){let e=this.api.getState("playing"),t=X(this.api.container),n=this.hasEnded(t),r=this.api.getState("currentTime"),s=this.api.getState("playbackState"),a=this.api.getState("error"),c=this.api.getState("source");c!==this.lastSource&&(this.lastSource=c,this.hasStarted=!1),e&&(this.hasStarted=!0);let l;(this.hasOverlayProbe?this.isOverlayVisible():a)||s==="loading"||e||t&&!t.paused?l=!1:n?l=!0:this.hasStarted||r!==0?l=!1:l=s==="idle"||s==="ready",le(this.el,n?_.replay:_.play),J(this.el,"aria-label",n?"Replay":"Play"),this.el.classList.toggle("sp-big-play--visible",l)}hasEnded(e){return e?e.ended:!!this.api.getState("ended")}start(){let e=X(this.api.container);e&&(e.ended&&vn(this.api,e)===null||e.play().catch(()=>{}))}destroy(){this.el.removeEventListener("click",this.clickHandler),this.el.remove()}};var Ut=class{constructor(){this.config=null;this.loaded=!1;this.el=S("div",{className:"sp-thumbnail-preview"}),this.img=S("div",{className:"sp-thumbnail-preview__img"}),this.el.appendChild(this.img)}getElement(){return this.el}setConfig(e){if(this.config=e,this.loaded=!1,e){this.img.style.width=`${e.width}px`,this.img.style.height=`${e.height}px`,this.el.style.width=`${e.width}px`,this.el.style.height=`${e.height}px`;let t=new Image;t.onload=()=>{this.loaded=!0},t.onerror=()=>{this.config=null,this.loaded=!1},t.src=e.src}}show(e,t){if(!this.config||!this.loaded){this.el.style.display="none";return}let{src:n,width:r,height:s,columns:a,interval:c}=this.config,l=Math.floor(e/c),d=l%a,E=Math.floor(l/a);this.img.style.backgroundImage=`url(${n})`,this.img.style.backgroundPosition=`-${d*r}px -${E*s}px`,this.img.style.backgroundSize=`${a*r}px auto`,this.img.style.width=`${r}px`,this.img.style.height=`${s}px`,this.el.style.left=`${t*100}%`,this.el.style.display=""}hide(){this.el.style.display="none"}isConfigured(){return this.config!==null}destroy(){this.el.remove()}};var ys=new WeakMap,Qn=new WeakMap;function Gr(i,e){Qn.set(i,e);let t=ys.get(i);return t&&e.setFactory(t.factory),()=>{Qn.get(i)===e&&Qn.delete(i)}}var bs=new Set(["ArrowLeft","ArrowRight","Home","End"]),zt=class{constructor(e,t={}){this.isDragging=!1;this.lastSeekTime=0;this.seekThrottleMs=100;this.wasPlayingBeforeDrag=!1;this.renderedChapters=null;this.renderedDuration=0;this.extension=null;this.detachTimelineHost=null;this.extensionDragging=!1;this.extensionEditing=!1;this.onMouseDown=e=>{if(this.isExtensionInput(e))return;e.preventDefault(),this.extension?.onSeekStart();let t=X(this.api.container);this.wasPlayingBeforeDrag=t?!t.paused:!1,this.isDragging=!0,this.el.classList.add("sp-progress--dragging"),this.lastSeekTime=0,this.seek(e.clientX,!0)};this.onDocMouseMove=e=>{this.isDragging&&(this.seek(e.clientX),this.updateVisualPosition(e.clientX))};this.onMouseUp=e=>{if(this.isDragging&&(this.seek(e.clientX,!0),this.isDragging=!1,this.el.classList.remove("sp-progress--dragging"),this.extension?.onSeekEnd(),this.wasPlayingBeforeDrag)){let t=X(this.api.container);if(t&&t.paused){let n=()=>{t.removeEventListener("seeked",n),t.play().catch(()=>{})};t.addEventListener("seeked",n)}}};this.onTouchStart=e=>{if(this.isExtensionInput(e))return;e.preventDefault(),this.extension?.onSeekStart();let t=X(this.api.container);this.wasPlayingBeforeDrag=t?!t.paused:!1,this.isDragging=!0,this.el.classList.add("sp-progress--dragging"),this.lastSeekTime=0,this.seek(e.touches[0].clientX,!0)};this.onDocTouchMove=e=>{this.isDragging&&(e.preventDefault(),this.seek(e.touches[0].clientX),this.updateVisualPosition(e.touches[0].clientX))};this.onTouchEnd=e=>{if(this.isDragging){let t=e.changedTouches?.[0]?.clientX;if(t!==void 0&&this.seek(t,!0),this.isDragging=!1,this.el.classList.remove("sp-progress--dragging"),this.extension?.onSeekEnd(),this.wasPlayingBeforeDrag){let n=X(this.api.container);if(n&&n.paused){let r=()=>{n.removeEventListener("seeked",r),n.play().catch(()=>{})};n.addEventListener("seeked",r)}}this.tooltip.style.opacity="",this.thumbnailPreview.hide()}};this.onMouseMove=e=>{this.isExtensionInput(e)||this.updateTooltip(e.clientX)};this.onMouseLeave=()=>{this.isDragging||(this.tooltip.style.opacity="",this.thumbnailPreview.hide())};this.onKeyDown=e=>{let t=X(this.api.container);if(t&&bs.has(e.key)){this.extension?.onSeekStart();try{this.applyKeyboardSeek(e,t)}finally{this.extension?.onSeekEnd()}}};this.api=e,this.options=t,this.wrapper=S("div",{className:"sp-progress-wrapper"}),this.el=S("div",{className:"sp-progress"});let n=S("div",{className:"sp-progress__track"});this.buffered=S("div",{className:"sp-progress__buffered"}),this.filled=S("div",{className:"sp-progress__filled"}),this.markers=S("div",{className:"sp-progress__markers"}),this.handle=S("div",{className:"sp-progress__handle"}),this.tooltip=S("div",{className:"sp-progress__tooltip"}),this.tooltip.textContent="0:00",this.thumbnailPreview=new Ut,n.appendChild(this.buffered),n.appendChild(this.filled),n.appendChild(this.markers),n.appendChild(this.handle),this.el.appendChild(n),this.el.appendChild(this.thumbnailPreview.getElement()),this.el.appendChild(this.tooltip),this.wrapper.appendChild(this.el),this.extensionLayer=S("div",{className:"sp-progress__extension"}),this.wrapper.appendChild(this.extensionLayer),this.el.setAttribute("role","slider"),this.el.setAttribute("aria-label","Seek"),this.el.setAttribute("aria-valuemin","0"),this.el.setAttribute("aria-valuemax","0"),this.el.setAttribute("aria-valuenow","0"),this.el.setAttribute("aria-valuetext","0:00"),this.el.setAttribute("tabindex","0"),this.wrapper.addEventListener("mousedown",this.onMouseDown),this.wrapper.addEventListener("mousemove",this.onMouseMove),this.wrapper.addEventListener("mouseleave",this.onMouseLeave),this.wrapper.addEventListener("touchstart",this.onTouchStart,{passive:!1}),this.el.addEventListener("keydown",this.onKeyDown),document.addEventListener("mousemove",this.onDocMouseMove),document.addEventListener("mouseup",this.onMouseUp),document.addEventListener("touchmove",this.onDocTouchMove,{passive:!1}),document.addEventListener("touchend",this.onTouchEnd),document.addEventListener("touchcancel",this.onTouchEnd),this.detachTimelineHost=Gr(this.api.container,{setFactory:r=>this.mountExtension(r)})}mountExtension(e){if(this.extension&&(this.extension.destroy(),this.extension=null,this.setExtensionDragging(!1),this.setExtensionEditing(!1),Ft(this.extensionLayer)),!e)return;let t={element:this.extensionLayer,getRailRect:()=>this.el.getBoundingClientRect(),setEditing:n=>this.setExtensionEditing(n),setDragging:n=>this.setExtensionDragging(n)};this.extension=e(t),this.extension.update()}isTimelineEditing(){return this.extensionEditing}setExtensionEditing(e){this.extensionEditing!==e&&(this.extensionEditing=e,this.wrapper.classList.toggle("sp-progress-wrapper--editing",e),e&&this.show(),this.options.onEditingChange?.(e))}setExtensionDragging(e){this.extensionDragging!==e&&(this.extensionDragging=e,this.wrapper.classList.toggle("sp-progress-wrapper--ext-dragging",e),e?(this.isDragging=!1,this.el.classList.remove("sp-progress--dragging"),this.tooltip.style.opacity="0",this.thumbnailPreview.hide()):this.tooltip.style.opacity="")}isExtensionInput(e){if(this.extensionDragging)return!0;let t=e.target;return t instanceof Node&&this.extensionLayer.contains(t)}render(){return this.wrapper}show(){this.wrapper.classList.add("sp-progress-wrapper--visible")}hide(){this.wrapper.classList.remove("sp-progress-wrapper--visible")}setThumbnails(e){this.thumbnailPreview.setConfig(e)}update(){let e=this.api.getState("currentTime")||0,t=this.api.getState("duration")||0,n=this.api.getState("buffered"),r=this.api.getState("live"),s=this.api.getState("seekableRange"),a=this.api.getState("thumbnails");if(a&&!this.thumbnailPreview.isConfigured()&&this.thumbnailPreview.setConfig(a),this.el.classList.toggle("sp-progress--live",!!r),this.updateMarkers(t,r,s),r&&s){let c=s.end-s.start;if(c>0){let l=(e-s.start)/c*100;this.filled.style.width=`${Math.max(0,Math.min(100,l))}%`,this.handle.style.left=`${Math.max(0,Math.min(100,l))}%`}if(n&&n.length>0){let l=s.end-s.start;if(l>0){let E=(n.end(n.length-1)-s.start)/l*100;this.buffered.style.width=`${Math.max(0,Math.min(100,E))}%`}}this.el.setAttribute("aria-valuemax",String(Math.floor(s.end))),this.el.setAttribute("aria-valuenow",String(Math.floor(e))),this.el.setAttribute("aria-valuetext",`${Math.floor(s.end-e)} seconds behind live`)}else if(t>0){let c=e/t*100;if(this.filled.style.width=`${c}%`,this.handle.style.left=`${c}%`,n&&n.length>0){let d=n.end(n.length-1)/t*100;this.buffered.style.width=`${d}%`}this.el.setAttribute("aria-valuemax",String(Math.floor(t))),this.el.setAttribute("aria-valuenow",String(Math.floor(e))),this.el.setAttribute("aria-valuetext",Ie(e))}this.extension?.update()}chapterLabelAt(e){let t=this.api.getState("chapters")??[];for(let n=t.length-1;n>=0;n--){let r=t[n];if(e<r.time)continue;let s=t[n+1],a=r.endTime??(s?s.time:1/0);return e<a?r.label:null}return null}updateMarkers(e,t,n){let r=this.api.getState("chapters")??[],s=t?n?n.end-n.start:0:e;if(r.length===0||s<=0){this.renderedChapters!==null&&(this.markers.textContent="",this.renderedChapters=null,this.renderedDuration=0);return}if(r===this.renderedChapters&&s===this.renderedDuration)return;let a=t&&n?n.start:0;this.markers.textContent="";for(let c of r){if(c.time<=a)continue;let l=(c.time-a)/s*100;if(l<=0||l>=100)continue;let d=S("div",{className:"sp-progress__marker"});d.style.left=`${l}%`,d.title=c.label,this.markers.appendChild(d)}this.renderedChapters=r,this.renderedDuration=s}getTimeFromPosition(e){let t=this.el.getBoundingClientRect(),n=Math.max(0,Math.min(1,(e-t.left)/t.width)),r=this.api.getState("live"),s=this.api.getState("seekableRange");if(r&&s){let l=s.end-s.start,d=s.start+n*l;return Number.isFinite(d)?d:null}let a=this.api.getState("duration")||0,c=n*a;return Number.isFinite(c)?c:null}updateTooltip(e){let t=this.el.getBoundingClientRect(),n=Math.max(0,Math.min(1,(e-t.left)/t.width)),r=this.getTimeFromPosition(e)??0,s=this.api.getState("live"),a=this.api.getState("seekableRange");if(s&&a){let l=a.end-r;this.tooltip.textContent=Je(l)}else this.tooltip.textContent=Ie(r);let c=this.chapterLabelAt(r);if(c){let l=S("span",{className:"sp-progress__tooltip-chapter"});l.textContent=c,this.tooltip.appendChild(l)}this.tooltip.style.left=`${n*100}%`,this.thumbnailPreview.isConfigured()&&this.thumbnailPreview.show(r,n)}updateVisualPosition(e){let t=this.el.getBoundingClientRect(),n=Math.max(0,Math.min(1,(e-t.left)/t.width));this.filled.style.width=`${n*100}%`,this.handle.style.left=`${n*100}%`}applyKeyboardSeek(e,t){let r=this.api.getState("live"),s=this.api.getState("seekableRange");if(r&&s)switch(e.key){case"ArrowLeft":e.preventDefault(),t.currentTime=Math.max(s.start,t.currentTime-5);break;case"ArrowRight":e.preventDefault(),t.currentTime=Math.min(s.end,t.currentTime+5);break;case"Home":e.preventDefault(),t.currentTime=s.start;break;case"End":e.preventDefault(),t.currentTime=s.end;break}else{let a=this.api.getState("duration")||0;switch(e.key){case"ArrowLeft":e.preventDefault(),t.currentTime=Math.max(0,t.currentTime-5);break;case"ArrowRight":e.preventDefault(),t.currentTime=Math.min(a,t.currentTime+5);break;case"Home":e.preventDefault(),t.currentTime=0;break;case"End":e.preventDefault(),t.currentTime=a;break}}this.api.emit("playback:seeking",{time:t.currentTime})}seek(e,t=!1){let n=X(this.api.container);if(!n)return;let r=Date.now();if(!t&&this.isDragging&&r-this.lastSeekTime<this.seekThrottleMs)return;this.lastSeekTime=r;let s=this.getTimeFromPosition(e);s!==null&&Number.isFinite(s)&&(n.currentTime=s,t&&this.api.emit("playback:seeking",{time:s}))}destroy(){this.detachTimelineHost?.(),this.detachTimelineHost=null,this.extension?.destroy(),this.extension=null,this.wrapper.removeEventListener("mousedown",this.onMouseDown),this.wrapper.removeEventListener("mousemove",this.onMouseMove),this.wrapper.removeEventListener("mouseleave",this.onMouseLeave),this.wrapper.removeEventListener("touchstart",this.onTouchStart),this.el.removeEventListener("keydown",this.onKeyDown),document.removeEventListener("mousemove",this.onDocMouseMove),document.removeEventListener("mouseup",this.onMouseUp),document.removeEventListener("touchmove",this.onDocTouchMove),document.removeEventListener("touchend",this.onTouchEnd),document.removeEventListener("touchcancel",this.onTouchEnd),this.thumbnailPreview.destroy(),this.wrapper.remove()}};var $t=class{constructor(e){this.api=e,this.el=S("div",{className:"sp-time"}),this.el.setAttribute("aria-live","off")}render(){return this.el}update(){let e=this.api.getState("live"),t=this.api.getState("currentTime")||0,n=this.api.getState("duration")||0;if(e){let r=this.api.getState("seekableRange"),s=this.api.getState("liveEdge");this.el.classList.toggle("sp-time--live",!!r),this.el.style.display=r?"":"none";let a=r&&!s?Je(r.end-t):"LIVE";this.setText(a==="LIVE"?"":a)}else this.el.classList.remove("sp-time--live"),this.el.style.display="",this.setText(`${Ie(t)} / ${Ie(n)}`)}setText(e){this.el.textContent!==e&&(this.el.textContent=e),e?this.el.removeAttribute("aria-hidden"):this.el.setAttribute("aria-hidden","true")}destroy(){this.el.remove()}};var Kt=class{constructor(e){this.isDragging=!1;this.onMouseDown=e=>{e.preventDefault(),this.isDragging=!0,this.setVolume(this.getVolumeFromPosition(e.clientX))};this.onDocMouseMove=e=>{this.isDragging&&this.setVolume(this.getVolumeFromPosition(e.clientX))};this.onMouseUp=()=>{this.isDragging=!1};this.onTouchStart=e=>{e.preventDefault(),this.isDragging=!0,this.setVolume(this.getVolumeFromPosition(e.touches[0].clientX))};this.onDocTouchMove=e=>{this.isDragging&&(e.preventDefault(),this.setVolume(this.getVolumeFromPosition(e.touches[0].clientX)))};this.onTouchEnd=()=>{this.isDragging=!1};this.onKeyDown=e=>{let t=X(this.api.container);if(!t)return;let n=.1;switch(e.key){case"ArrowUp":case"ArrowRight":e.preventDefault(),this.setVolume(t.volume+n);break;case"ArrowDown":case"ArrowLeft":e.preventDefault(),this.setVolume(t.volume-n);break}};this.api=e,this.el=S("div",{className:"sp-volume"}),this.btn=S("button",{className:"sp-control sp-volume__btn","aria-label":"Mute",type:"button"}),this.btn.innerHTML=_.volumeHigh,this.btn.onclick=()=>this.toggleMute();let t=S("div",{className:"sp-volume__slider-wrap"});this.slider=S("div",{className:"sp-volume__slider"}),this.slider.setAttribute("role","slider"),this.slider.setAttribute("aria-label","Volume"),this.slider.setAttribute("aria-valuemin","0"),this.slider.setAttribute("aria-valuemax","100"),this.slider.setAttribute("tabindex","0"),this.level=S("div",{className:"sp-volume__level"}),this.slider.appendChild(this.level),t.appendChild(this.slider),this.el.appendChild(this.btn),this.el.appendChild(t),this.slider.addEventListener("mousedown",this.onMouseDown),this.slider.addEventListener("touchstart",this.onTouchStart,{passive:!1}),this.slider.addEventListener("keydown",this.onKeyDown),document.addEventListener("mousemove",this.onDocMouseMove),document.addEventListener("mouseup",this.onMouseUp),document.addEventListener("touchmove",this.onDocTouchMove,{passive:!1}),document.addEventListener("touchend",this.onTouchEnd),document.addEventListener("touchcancel",this.onTouchEnd)}render(){return this.el}update(){let e=this.api.getState("volume")??1,t=this.api.getState("muted")??!1,n,r;t||e===0?(n=_.volumeMute,r="Unmute"):e<.5?(n=_.volumeLow,r="Mute"):(n=_.volumeHigh,r="Mute"),le(this.btn,n),J(this.btn,"aria-label",r);let s=t?0:e,a=`${s*100}%`;this.level.style.width!==a&&(this.level.style.width=a);let c=Math.round(s*100);J(this.slider,"aria-valuenow",String(c)),J(this.slider,"aria-valuetext",`${c}%`)}toggleMute(){let e=X(this.api.container);e&&(e.muted=!e.muted)}setVolume(e){let t=X(this.api.container);if(!t)return;let n=Math.max(0,Math.min(1,e));t.volume=n,n>0&&t.muted&&(t.muted=!1)}getVolumeFromPosition(e){let t=this.slider.getBoundingClientRect();return Math.max(0,Math.min(1,(e-t.left)/t.width))}destroy(){this.slider.removeEventListener("mousedown",this.onMouseDown),this.slider.removeEventListener("touchstart",this.onTouchStart),this.slider.removeEventListener("keydown",this.onKeyDown),document.removeEventListener("mousemove",this.onDocMouseMove),document.removeEventListener("mouseup",this.onMouseUp),document.removeEventListener("touchmove",this.onDocTouchMove),document.removeEventListener("touchend",this.onTouchEnd),document.removeEventListener("touchcancel",this.onTouchEnd),this.el.remove()}};var qt=class{constructor(e){this.handleClick=()=>{this.seekToLive()};this.handleKeyDown=e=>{(e.key==="Enter"||e.key===" ")&&(e.preventDefault(),this.seekToLive())};this.api=e,this.el=S("div",{className:"sp-live"}),this.dot=S("div",{className:"sp-live__dot"}),this.label=document.createElement("span"),this.label.textContent="LIVE",this.el.appendChild(this.dot),this.el.appendChild(this.label),this.el.setAttribute("role","button"),this.el.setAttribute("aria-label","Live broadcast - currently at live edge"),this.el.setAttribute("tabindex","0"),this.el.addEventListener("click",this.handleClick),this.el.addEventListener("keydown",this.handleKeyDown)}render(){return this.el}update(){let e=this.api.getState("live"),t=this.api.getState("liveEdge");this.el.style.display=e?"":"none",t?(this.el.classList.remove("sp-live--behind"),this.label.textContent="LIVE",this.dot.setAttribute("aria-hidden","true"),this.el.setAttribute("aria-label","Live broadcast - currently at live edge")):(this.el.classList.add("sp-live--behind"),this.label.textContent="GO LIVE",this.dot.setAttribute("aria-hidden","true"),this.el.setAttribute("aria-label","Live broadcast - behind live edge, click to seek to live"))}seekToLive(){this.api.emit("live:seektolive",void 0)}destroy(){this.el.removeEventListener("click",this.handleClick),this.el.removeEventListener("keydown",this.handleKeyDown),this.el.remove()}};var Wt=class{constructor(e){this.isOpen=!1;this.lastQualitiesJson="";this.api=e,this.el=S("div",{className:"sp-quality"}),this.btn=ie("sp-quality__btn","Quality",_.settings),this.btnLabel=S("span",{className:"sp-quality__label"}),this.btnLabel.textContent="Auto",this.btn.appendChild(this.btnLabel),this.btn.addEventListener("click",t=>{t.stopPropagation(),this.toggle()}),this.menu=S("div",{className:"sp-quality-menu"}),this.menu.setAttribute("role","menu"),this.menu.addEventListener("click",t=>{t.stopPropagation()}),this.el.appendChild(this.btn),this.el.appendChild(this.menu),this.closeHandler=t=>{this.el.contains(t.target)||this.close()},document.addEventListener("click",this.closeHandler)}render(){return this.el}update(){let e=this.api.getState("qualities")||[],t=this.api.getState("currentQuality");this.el.style.display=e.length>0?"":"none",e.length===0&&this.isOpen&&this.close(),this.btnLabel.textContent=t?.label||"Auto";let n=JSON.stringify(e.map(s=>s.id)),r=t?.id||"auto";n!==this.lastQualitiesJson&&(this.lastQualitiesJson=n,this.rebuildMenu(e)),this.updateActiveStates(r)}rebuildMenu(e){this.menu.innerHTML="";let t=this.createMenuItem("Auto","auto");this.menu.appendChild(t);let n=[...e].sort((r,s)=>s.height-r.height);for(let r of n){if(r.id==="auto")continue;let s=this.createMenuItem(r.label,r.id);this.menu.appendChild(s)}}updateActiveStates(e){this.menu.querySelectorAll(".sp-quality-menu__item").forEach(n=>{let s=n.getAttribute("data-quality-id")===e;n.classList.toggle("sp-quality-menu__item--active",s)})}createMenuItem(e,t){let n=S("div",{className:"sp-quality-menu__item"});n.setAttribute("role","menuitem"),n.setAttribute("data-quality-id",t);let r=S("span",{className:"sp-quality-menu__label"});return r.textContent=e,n.appendChild(r),n.addEventListener("click",s=>{s.preventDefault(),s.stopPropagation(),this.selectQuality(t)}),n}selectQuality(e){this.api.emit("quality:select",{quality:e,auto:e==="auto"}),this.close()}toggle(){this.isOpen?this.close():this.open()}open(){this.isOpen=!0,this.menu.classList.add("sp-quality-menu--open"),this.btn.setAttribute("aria-expanded","true")}close(){this.isOpen=!1,this.menu.classList.remove("sp-quality-menu--open"),this.btn.setAttribute("aria-expanded","false")}isMenuOpen(){return this.isOpen}destroy(){document.removeEventListener("click",this.closeHandler),this.el.remove()}};function Es(){if(typeof navigator>"u")return!1;let i=navigator.userAgent;return/Chrome/.test(i)&&!/Edge|Edg/.test(i)}function ws(){return typeof HTMLVideoElement>"u"?!1:typeof HTMLVideoElement.prototype.webkitShowPlaybackTargetPicker=="function"}var bt=class{constructor(e,t){this.api=e,this.type=t,this.supported=t==="chromecast"?Es():ws();let n=t==="chromecast"?_.chromecast:_.airplay,r=t==="chromecast"?"Cast":"AirPlay";this.el=ie(`sp-cast sp-cast--${t}`,r,n),this.el.addEventListener("click",()=>this.handleClick()),this.supported||(this.el.style.display="none")}render(){return this.el}update(){if(!this.supported){this.el.style.display="none";return}if(this.type==="chromecast"){let e=this.api.getState("chromecastAvailable"),t=this.api.getState("chromecastActive");this.el.style.display="",this.el.disabled=!e&&!t,this.el.classList.toggle("sp-cast--active",!!t),this.el.classList.toggle("sp-cast--unavailable",!e&&!t),t?(le(this.el,_.chromecastConnected),J(this.el,"aria-label","Stop casting")):(le(this.el,_.chromecast),J(this.el,"aria-label",e?"Cast":"No Cast devices found"))}else{let e=this.api.getState("airplayActive");this.el.style.display="",this.el.disabled=!1,this.el.classList.toggle("sp-cast--active",!!e),this.el.classList.remove("sp-cast--unavailable"),J(this.el,"aria-label",e?"Stop AirPlay":"AirPlay")}}handleClick(){this.type==="chromecast"?this.handleChromecast():this.handleAirPlay()}handleChromecast(){let e=this.api.getPlugin("chromecast");e&&(e.isConnected()?e.endSession():e.requestSession().catch(()=>{}))}async handleAirPlay(){let e=this.api.getPlugin("airplay");e?await e.showPicker():X(this.api.container)?.webkitShowPlaybackTargetPicker?.()}destroy(){this.el.remove()}};var Gt=class{constructor(e){this.clickHandler=()=>{this.toggle().catch(()=>{})};this.api=e;let t=document.createElement("video");this.supported="pictureInPictureEnabled"in document||"webkitSetPresentationMode"in t,this.el=ie("sp-pip","Picture-in-Picture",_.pip),this.el.addEventListener("click",this.clickHandler),this.supported?(this.el.disabled=!0,this.el.setAttribute("aria-disabled","true")):this.el.style.display="none"}render(){return this.el}isMediaReady(){let e=X(this.api.container);return!!e&&e.readyState>=HTMLMediaElement.HAVE_METADATA}update(){if(!this.supported)return;let e=!!this.api.getState("pip"),t=e||this.isMediaReady();this.el.disabled=!t,J(this.el,"aria-disabled",String(!t)),le(this.el,e?_.exitPip:_.pip),J(this.el,"aria-label",e?"Exit Picture-in-Picture":"Picture-in-Picture"),this.el.classList.toggle("sp-pip--active",e)}async toggle(){let e=X(this.api.container);if(!e){this.api.logger.warn("PiP: video element not found");return}let t=document.pictureInPictureElement===e||e.webkitPresentationMode==="picture-in-picture";if(!t&&e.readyState<HTMLMediaElement.HAVE_METADATA){this.api.logger.debug("PiP: ignored, media not ready",{readyState:e.readyState});return}try{t?(document.pictureInPictureElement?await document.exitPictureInPicture():e.webkitSetPresentationMode&&e.webkitSetPresentationMode("inline"),this.api.logger.debug("PiP: exited")):(e.requestPictureInPicture?await e.requestPictureInPicture():e.webkitSetPresentationMode&&e.webkitSetPresentationMode("picture-in-picture"),this.api.logger.debug("PiP: entered"))}catch(n){let r=n instanceof Error?n.message:String(n);this.api.logger.warn("PiP: failed",{error:r})}}destroy(){this.el.removeEventListener("click",this.clickHandler),this.el.remove()}};var Qt=class{constructor(e){this.clickHandler=()=>{this.toggle()};this.api=e,this.el=ie("sp-fullscreen","Fullscreen",_.fullscreen),this.el.addEventListener("click",this.clickHandler)}render(){return this.el}update(){this.api.getState("fullscreen")?(le(this.el,_.exitFullscreen),J(this.el,"aria-label","Exit fullscreen")):(le(this.el,_.fullscreen),J(this.el,"aria-label","Fullscreen"))}async toggle(){let e=this.api.container;try{nt(e)?await it(e):await rt(e)}catch{}}destroy(){this.el.removeEventListener("click",this.clickHandler),this.el.remove()}};var jt=class{constructor(){this.el=S("div",{className:"sp-spacer"})}render(){return this.el}update(){}destroy(){this.el.remove()}};function Ss(i){if(!i)return"Something went wrong.";let e=i.code;if(e)switch(e){case"MEDIA_NETWORK_ERROR":return"Having trouble connecting. Check your internet and try again.";case"MEDIA_DECODE_ERROR":return"This video can't be played right now.";case"SOURCE_LOAD_FAILED":case"SOURCE_NOT_SUPPORTED":case"PROVIDER_NOT_FOUND":return"Unable to load video. Please try again.";case"PLAYBACK_FAILED":return"Playback stopped unexpectedly. Please try again.";case"MEDIA_APPEND_ERROR":return"Video playback was interrupted. Please try again.";case"MEDIA_BUFFER_FULL":return"Your device is low on video memory. Close other apps or tabs and try again.";case"PLAYLIST_INVALID":return"The stream is temporarily unavailable. Please try again."}let t=i.message?.toLowerCase()||"";return t.includes("network")||t.includes("timeout")||t.includes("fetch")||t.includes("connection")?"Having trouble connecting. Check your internet and try again.":t.includes("manifest")?"Unable to load video. Please try again.":t.includes("decode")||t.includes("media")||t.includes("format")||t.includes("codec")?"This video can't be played right now.":t.includes("not found")||t.includes("404")||t.includes("source")||t.includes("not supported")?"Video not found.":"Something went wrong."}var Yt=class{constructor(e){this.visible=!1;this.lastSource=null;this.handleRetry=()=>{if(this.retryBtn.disabled)return;this.retryBtn.disabled=!0,this.hide();let t=this.api.getState("source")?.src||this.lastSource;t&&this.api.emit("error:retry",{src:t}),setTimeout(()=>{this.retryBtn.disabled=!1},1e3)};this.handleDismiss=()=>{this.hide(),this.api.emit("error:dismiss",void 0)};this.api=e;let t=document.createElement("div");t.className="sp-error-overlay",t.setAttribute("role","alert"),t.setAttribute("aria-live","assertive");let n=document.createElement("div");n.className="sp-error-overlay__content";let r=document.createElement("div");r.className="sp-error-overlay__icon",r.innerHTML=_.error;let s=document.createElement("p");s.className="sp-error-overlay__message",s.textContent="Something went wrong.";let a=document.createElement("div");a.className="sp-error-overlay__actions",this.retryBtn=document.createElement("button"),this.retryBtn.className="sp-error-overlay__retry",this.retryBtn.setAttribute("type","button"),this.retryBtn.setAttribute("aria-label","Try again"),this.retryBtn.textContent="Try Again",this.retryBtn.addEventListener("click",this.handleRetry),this.dismissBtn=document.createElement("button"),this.dismissBtn.className="sp-error-overlay__dismiss",this.dismissBtn.setAttribute("type","button"),this.dismissBtn.setAttribute("aria-label","Go back"),this.dismissBtn.textContent="Go Back",this.dismissBtn.addEventListener("click",this.handleDismiss),a.appendChild(this.retryBtn),a.appendChild(this.dismissBtn),n.appendChild(r),n.appendChild(s),n.appendChild(a),t.appendChild(n),this.el=t}render(){return this.el}show(e){let t=Ss(e),n=this.el.querySelector(".sp-error-overlay__message");n&&(n.textContent=t);let r=this.api.getState("source");r?.src&&(this.lastSource=r.src),this.visible=!0,this.retryBtn.disabled=!1,this.el.classList.remove("sp-error-overlay--reconnecting"),this.el.classList.add("sp-error-overlay--visible")}showReconnecting(){let e=this.el.querySelector(".sp-error-overlay__message");e&&(e.textContent="Connection lost. Reconnecting...");let t=this.api.getState("source");t?.src&&(this.lastSource=t.src),this.visible=!0,this.retryBtn.disabled=!1,this.el.classList.add("sp-error-overlay--reconnecting"),this.el.classList.add("sp-error-overlay--visible")}hide(){this.visible=!1,this.el.classList.remove("sp-error-overlay--visible"),this.el.classList.remove("sp-error-overlay--reconnecting")}isVisible(){return this.visible}update(){let e=this.api.getState("playbackState");this.visible&&e!=="error"&&e!=="loading"&&this.api.getState("playing")&&this.hide()}destroy(){this.retryBtn.removeEventListener("click",this.handleRetry),this.dismissBtn.removeEventListener("click",this.handleDismiss),this.el.remove()}};var Qr=[{label:"White",value:"white"},{label:"Yellow",value:"yellow"},{label:"Green",value:"green"},{label:"Cyan",value:"cyan"},{label:"Blue",value:"blue"},{label:"Magenta",value:"magenta"},{label:"Red",value:"red"},{label:"Black",value:"black"}],jr=[{panel:"caption-style:size",field:"fontSize",label:"Text size",options:[50,75,100,150,200].map(i=>({label:`${i}%`,value:i}))},{panel:"caption-style:color",field:"color",label:"Text color",options:Qr},{panel:"caption-style:bg-color",field:"backgroundColor",label:"Background color",options:Qr},{panel:"caption-style:bg-opacity",field:"backgroundOpacity",label:"Background opacity",options:[0,.25,.5,.75,1].map(i=>({label:`${i*100}%`,value:i}))},{panel:"caption-style:edge",field:"edgeStyle",label:"Edge style",options:[{label:"None",value:"none"},{label:"Drop shadow",value:"drop-shadow"},{label:"Raised",value:"raised"},{label:"Depressed",value:"depressed"},{label:"Outline",value:"outline"}]},{panel:"caption-style:font",field:"fontFamily",label:"Font",options:[{label:"Sans-serif",value:"sans-serif"},{label:"Serif",value:"serif"},{label:"Monospace",value:"monospace"}]}];function ks(i){return i==="caption-style"?"captions":i.startsWith("caption-style:")?"caption-style":"main"}var Ls=90,Ts=60,xs=[{label:"0.5x",value:.5},{label:"0.75x",value:.75},{label:"Normal",value:1},{label:"1.25x",value:1.25},{label:"1.5x",value:1.5},{label:"2x",value:2}],Xt=class{constructor(e){this.isOpen=!1;this.currentPanel="main";this.pendingFocusFrame=0;this.lastQualitiesJson="";this.lastSpeedAvailable=!0;this.lastCaptionStyleJson="";this.withdrawnRate=null;this.speedLatch={source:void 0,shown:!1};this.api=e,this.el=S("div",{className:"sp-settings"}),this.btn=ie("sp-settings__btn","Settings",_.settings),this.btn.setAttribute("aria-haspopup","true"),this.btn.setAttribute("aria-expanded","false"),this.btn.addEventListener("click",t=>{t.stopPropagation(),this.toggle()}),this.panel=S("div",{className:"sp-settings-panel"}),this.panel.setAttribute("role","menu"),this.panel.addEventListener("click",t=>t.stopPropagation()),this.el.appendChild(this.btn),this.el.appendChild(this.panel),this.closeHandler=t=>{this.el.contains(t.target)||this.close(!1)},document.addEventListener("click",this.closeHandler),this.keyHandler=t=>{if(this.isOpen){if(t.key==="Escape"){t.preventDefault(),t.stopPropagation(),this.currentPanel!=="main"?this.showPanel(ks(this.currentPanel)):this.close();return}if(t.key==="ArrowDown"||t.key==="ArrowUp"){t.preventDefault(),t.stopPropagation(),this.navigateItems(t.key==="ArrowDown"?1:-1);return}t.key==="Tab"&&(t.preventDefault(),t.stopPropagation(),this.navigateItems(t.shiftKey?-1:1))}},document.addEventListener("keydown",this.keyHandler)}render(){return this.el}update(){let e=this.isSpeedAvailable();e?this.restoreRate():this.resetRate();let t=this.hasRows();this.el.style.display=t?"":"none",this.isOpen&&!t&&this.close(!1),e!==this.lastSpeedAvailable&&(this.lastSpeedAvailable=e,this.isOpen&&(this.currentPanel==="main"||this.currentPanel==="speed")&&this.showPanel("main"));let n=this.api.getState("qualities")||[],r=JSON.stringify(n.map(s=>s.id));r!==this.lastQualitiesJson&&(this.lastQualitiesJson=r,this.isOpen&&this.currentPanel==="quality"&&this.renderQualityPanel()),this.isOpen&&(this.currentPanel==="quality"?this.updateQualityActiveStates():this.currentPanel==="speed"?this.updateSpeedActiveStates():this.currentPanel==="captions"?this.updateCaptionsActiveStates():this.currentPanel==="audio"?this.updateAudioActiveStates():this.currentPanel.startsWith("caption-style")&&this.updateCaptionStylePanel())}updateCaptionStylePanel(){if((this.api.getState("textTracks")||[]).length===0||!this.getCaptionStyleApi()){this.showPanel("main");return}if(this.captionStyleJson()===this.lastCaptionStyleJson)return;let t=this.getFocusableItems().indexOf(document.activeElement);this.renderPanel(this.currentPanel),t!==-1&&this.getFocusableItems()[t]?.focus()}getCaptionStyleApi(){let e=this.api.getPlugin("captions");return!e||typeof e.getCaptionStyle!="function"||typeof e.getCaptionStyleOverrides!="function"||typeof e.setCaptionStyle!="function"||typeof e.resetCaptionStyle!="function"?null:e}captionStyleJson(){let e=this.getCaptionStyleApi();return e?JSON.stringify([e.getCaptionStyle(),e.getCaptionStyleOverrides()]):""}isSpeedAvailable(){let e=this.api.getState("source");this.speedLatch.source!==e&&(this.speedLatch={source:e,shown:!1},this.withdrawnRate=null);let t=this.api.getState("live"),n=this.api.getState("seekableRange"),r=n?n.end-n.start:0;return!n||r<Ts?this.speedLatch.shown=!1:t&&r>=Ls&&(this.speedLatch.shown=!0),!t||this.speedLatch.shown}resetRate(){let e=this.api.container.querySelector("video"),t=e?e.playbackRate:this.api.getState("playbackRate")??1;t!==1&&(this.withdrawnRate={rate:t,src:this.api.getState("source")?.src},this.api.emit("playback:ratechange",{rate:1}),e&&(e.playbackRate=1))}restoreRate(){let e=this.withdrawnRate;if(!e||(this.withdrawnRate=null,e.src!==this.api.getState("source")?.src))return;this.api.emit("playback:ratechange",{rate:e.rate});let t=this.api.container.querySelector("video");t&&(t.playbackRate=e.rate)}hasRows(){return this.isSpeedAvailable()||(this.api.getState("qualities")||[]).length>0||(this.api.getState("textTracks")||[]).length>0||(this.api.getState("audioTracks")||[]).length>1}toggle(){this.isOpen?this.close():this.open()}open(){this.isOpen=!0,this.currentPanel="main",this.renderMainPanel(),this.panel.classList.add("sp-settings-panel--open"),this.btn.setAttribute("aria-expanded","true"),this.scheduleFocus()}close(e=!0){let t=this.isOpen;cancelAnimationFrame(this.pendingFocusFrame),this.pendingFocusFrame=0,this.isOpen=!1,this.currentPanel="main",this.panel.classList.remove("sp-settings-panel--open"),this.btn.setAttribute("aria-expanded","false"),t&&e&&this.btn.focus()}showPanel(e,t){this.currentPanel=e,this.renderPanel(e),this.scheduleFocus(t)}renderPanel(e){switch(e){case"main":this.renderMainPanel();break;case"quality":this.renderQualityPanel();break;case"speed":this.renderSpeedPanel();break;case"captions":this.renderCaptionsPanel();break;case"audio":this.renderAudioPanel();break;case"caption-style":this.renderCaptionStylePanel();break;default:this.renderCaptionStyleOptionPanel(e);break}}renderMainPanel(){this.panel.innerHTML="",this.panel.className="sp-settings-panel sp-settings-panel--open sp-settings-panel--main";let e=this.api.getState("qualities")||[],t=this.api.getState("currentQuality"),n=this.api.getState("playbackRate")??1;if(e.length>0){let l=this.createMainRow("Quality",t?.label||"Auto",()=>this.showPanel("quality"));this.panel.appendChild(l)}if((this.api.getState("textTracks")||[]).length>0){let l=this.api.getState("currentTextTrack"),d=l?l.label:"Off",E=this.createMainRow("Captions",d,()=>this.showPanel("captions"));this.panel.appendChild(E)}if((this.api.getState("audioTracks")||[]).length>1){let l=this.api.getState("currentAudioTrack"),d=this.createMainRow("Audio",l?.label||"Default",()=>this.showPanel("audio"));this.panel.appendChild(d)}if(!this.isSpeedAvailable())return;let a=n===1?"Normal":`${n}x`,c=this.createMainRow("Speed",a,()=>this.showPanel("speed"));this.panel.appendChild(c)}createMainRow(e,t,n){let r=S("div",{className:"sp-settings-panel__row"});r.setAttribute("role","menuitem"),r.setAttribute("tabindex","0"),r.setAttribute("aria-haspopup","true");let s=S("span",{className:"sp-settings-panel__label"});s.textContent=e;let a=S("span",{className:"sp-settings-panel__value"});a.textContent=t;let c=S("span",{className:"sp-settings-panel__arrow"});return c.innerHTML=_.chevronDown,a.appendChild(c),r.appendChild(s),r.appendChild(a),r.addEventListener("click",l=>{l.preventDefault(),n()}),r.addEventListener("keydown",l=>{(l.key==="Enter"||l.key===" ")&&(l.preventDefault(),n())}),r}renderQualityPanel(){this.panel.innerHTML="",this.panel.className="sp-settings-panel sp-settings-panel--open sp-settings-panel--sub";let e=this.createSubHeader("Quality");this.panel.appendChild(e);let t=this.api.getState("qualities")||[],r=this.api.getState("currentQuality")?.id||"auto",s=this.createChoiceGroup("Quality"),a=this.createChoiceItem("Auto","auto",r==="auto");a.addEventListener("click",l=>{l.preventDefault(),this.selectQuality("auto")}),s.appendChild(a);let c=[...t].sort((l,d)=>d.height-l.height);for(let l of c){if(l.id==="auto")continue;let d=this.createChoiceItem(l.label,l.id,l.id===r);d.addEventListener("click",E=>{E.preventDefault(),this.selectQuality(l.id)}),s.appendChild(d)}this.panel.appendChild(s)}renderSpeedPanel(){this.panel.innerHTML="",this.panel.className="sp-settings-panel sp-settings-panel--open sp-settings-panel--sub";let e=this.createSubHeader("Speed");this.panel.appendChild(e);let t=this.api.getState("playbackRate")??1,n=this.createChoiceGroup("Speed");for(let r of xs){let s=Math.abs(t-r.value)<.01,a=this.createChoiceItem(r.label,String(r.value),s);a.addEventListener("click",c=>{c.preventDefault(),this.selectSpeed(r.value)}),n.appendChild(a)}this.panel.appendChild(n)}renderCaptionsPanel(){this.panel.innerHTML="",this.panel.className="sp-settings-panel sp-settings-panel--open sp-settings-panel--sub";let e=this.createSubHeader("Captions");this.panel.appendChild(e);let t=this.api.getState("textTracks")||[],r=this.api.getState("currentTextTrack")?.id??null,s=this.createChoiceGroup("Captions"),a=this.createChoiceItem("Off","off",r===null);a.setAttribute("data-settings-action","captions-off"),a.addEventListener("click",l=>{l.preventDefault(),this.selectCaption(null)}),s.appendChild(a);for(let l of t){let d=this.createChoiceItem(l.label,l.id,r!==null&&l.id===r);d.addEventListener("click",E=>{E.preventDefault(),this.selectCaption(l.id)}),s.appendChild(d)}this.panel.appendChild(s);let c=this.getCaptionStyleApi();if(c){let l=Object.keys(c.getCaptionStyleOverrides()).length>0,d=this.createMainRow("Style",l?"Custom":"Default",()=>this.showPanel("caption-style"));this.panel.appendChild(d)}}renderCaptionStylePanel(){this.panel.innerHTML="",this.panel.className="sp-settings-panel sp-settings-panel--open sp-settings-panel--sub",this.panel.appendChild(this.createSubHeader("Caption style","captions"));let e=this.getCaptionStyleApi();if(this.lastCaptionStyleJson=this.captionStyleJson(),!e)return;let t=e.getCaptionStyle();for(let r of jr){let s=t[r.field],a=s===void 0?"Default":r.options.find(l=>l.value===s)?.label??String(s),c=this.createMainRow(r.label,a,()=>this.showPanel(r.panel));c.setAttribute("data-field",r.field),this.panel.appendChild(c)}let n=this.createMenuItem("Reset","reset");n.addEventListener("click",r=>{r.preventDefault(),this.getCaptionStyleApi()?.resetCaptionStyle(),this.showPanel("caption-style")}),this.panel.appendChild(n)}renderCaptionStyleOptionPanel(e){this.panel.innerHTML="",this.panel.className="sp-settings-panel sp-settings-panel--open sp-settings-panel--sub";let t=jr.find(c=>c.panel===e);if(!t)return;this.panel.appendChild(this.createSubHeader(t.label,"caption-style"));let n=this.getCaptionStyleApi();if(this.lastCaptionStyleJson=this.captionStyleJson(),!n)return;let r=n.getCaptionStyleOverrides()[t.field],s=this.createChoiceGroup(t.label),a=this.createChoiceItem("Default","default",r===void 0);a.addEventListener("click",c=>{c.preventDefault(),this.selectCaptionStyle(t.field,null)}),s.appendChild(a);for(let c of t.options){let l=this.createChoiceItem(c.label,String(c.value),c.value===r);l.addEventListener("click",d=>{d.preventDefault(),this.selectCaptionStyle(t.field,c.value)}),s.appendChild(l)}this.panel.appendChild(s)}selectCaptionStyle(e,t){this.getCaptionStyleApi()?.setCaptionStyle({[e]:t}),this.showPanel("caption-style",`[data-field="${e}"]`)}renderAudioPanel(){this.panel.innerHTML="",this.panel.className="sp-settings-panel sp-settings-panel--open sp-settings-panel--sub";let e=this.createSubHeader("Audio");this.panel.appendChild(e);let t=this.api.getState("audioTracks")||[],r=this.api.getState("currentAudioTrack")?.id??null,s=this.createChoiceGroup("Audio");for(let a of t){let c=this.createChoiceItem(a.label,a.id,a.id===r);c.addEventListener("click",l=>{l.preventDefault(),this.selectAudioTrack(a.id)}),s.appendChild(c)}this.panel.appendChild(s)}selectAudioTrack(e){this.api.emit("track:audio",{trackId:e}),this.close()}updateAudioActiveStates(){let t=this.api.getState("currentAudioTrack")?.id??null;this.updateCheckedStates(n=>n===t)}selectCaption(e){this.api.emit("track:text",{trackId:e}),this.close()}updateCaptionsActiveStates(){let t=this.api.getState("currentTextTrack")?.id??null;this.updateCheckedStates((n,r)=>r.getAttribute("data-settings-action")==="captions-off"?t===null:t!==null&&n===t)}createSubHeader(e,t="main"){let n=S("div",{className:"sp-settings-panel__header"});n.setAttribute("role","menuitem"),n.setAttribute("tabindex","0");let r=S("span",{className:"sp-settings-panel__back"});r.innerHTML=_.chevronUp;let s=S("span",{className:"sp-settings-panel__header-label"});return s.textContent=e,n.appendChild(r),n.appendChild(s),n.addEventListener("click",a=>{a.preventDefault(),this.showPanel(t)}),n.addEventListener("keydown",a=>{(a.key==="Enter"||a.key===" ")&&(a.preventDefault(),this.showPanel(t))}),n}createChoiceGroup(e){let t=S("div");return t.setAttribute("role","group"),t.setAttribute("aria-label",e),t}createChoiceItem(e,t,n){let r=this.createMenuItem(e,t);return r.setAttribute("role","menuitemradio"),this.setChecked(r,n),r}setChecked(e,t){e.classList.toggle("sp-settings-panel__item--active",t),J(e,"aria-checked",String(t))}updateCheckedStates(e){this.panel.querySelectorAll('[role="menuitemradio"]').forEach(t=>{this.setChecked(t,e(t.getAttribute("data-id"),t))})}createMenuItem(e,t){let n=S("div",{className:"sp-settings-panel__item"});n.setAttribute("role","menuitem"),n.setAttribute("tabindex","0"),n.setAttribute("data-id",t);let r=S("span");r.textContent=e;let s=S("span",{className:"sp-settings-panel__check"});return s.innerHTML=_.checkmark,s.setAttribute("aria-hidden","true"),n.appendChild(r),n.appendChild(s),n.addEventListener("keydown",a=>{(a.key==="Enter"||a.key===" ")&&(a.preventDefault(),n.click())}),n}selectQuality(e){this.api.emit("quality:select",{quality:e,auto:e==="auto"}),this.close()}selectSpeed(e){if(!this.isSpeedAvailable())return;this.api.emit("playback:ratechange",{rate:e});let t=this.api.container.querySelector("video");t&&(t.playbackRate=e),this.close()}updateQualityActiveStates(){let t=this.api.getState("currentQuality")?.id||"auto";this.updateCheckedStates(n=>n===t)}updateSpeedActiveStates(){let e=this.api.getState("playbackRate")??1;this.updateCheckedStates(t=>Math.abs(e-parseFloat(t||"1"))<.01)}getFocusableItems(){return Array.from(this.panel.querySelectorAll('[role="menuitem"], [role="menuitemradio"]'))}scheduleFocus(e){let t=this.currentPanel;cancelAnimationFrame(this.pendingFocusFrame),this.pendingFocusFrame=requestAnimationFrame(()=>{if(this.pendingFocusFrame=0,!this.isOpen||this.currentPanel!==t)return;((e?this.panel.querySelector(e):null)??this.getFocusableItems()[0])?.focus()})}navigateItems(e){let t=this.getFocusableItems();if(t.length===0)return;let n=document.activeElement,r=t.indexOf(n),s;r===-1?s=e===1?0:t.length-1:s=(r+e+t.length)%t.length,t[s].focus()}getPanel(){return this.currentPanel}isMenuOpen(){return this.isOpen}destroy(){cancelAnimationFrame(this.pendingFocusFrame),this.pendingFocusFrame=0,document.removeEventListener("click",this.closeHandler),document.removeEventListener("keydown",this.keyHandler),this.el.remove()}};var Ps=10,Et=class{constructor(e,t,n=Ps){this.clickHandler=()=>{this.skip()};this.api=e,this.direction=t,this.seconds=n;let r=t==="backward"?_.replay10:_.forward10,s=t==="backward"?`Rewind ${n} seconds`:`Forward ${n} seconds`;this.el=ie(`sp-skip sp-skip--${t}`,s,r),this.el.addEventListener("click",this.clickHandler)}render(){return this.el}update(){let e=this.api.getState("live"),t=this.api.getState("duration")??0,n=this.api.getState("seekableRange");if(e&&!n){this.el.style.display="none";return}if(e&&n){this.el.style.display="";return}if(t===0){this.el.style.display="none";return}this.el.style.display=""}skip(){let e=X(this.api.container);if(!e)return;let t=this.api.getState("live"),n=this.api.getState("seekableRange"),r;if(t&&n){if(this.direction==="forward"&&this.api.getState("liveEdge"))return;r=this.direction==="backward"?Math.max(n.start,e.currentTime-this.seconds):Math.min(n.end,e.currentTime+this.seconds)}else{let s=e.duration||0;if(!s||!isFinite(s))return;r=this.direction==="backward"?Math.max(0,e.currentTime-this.seconds):Math.min(s,e.currentTime+this.seconds)}e.currentTime=r,this.api.emit("playback:seeking",{time:r})}destroy(){this.el.removeEventListener("click",this.clickHandler),this.el.remove()}};function yn(i){let e=i.getState("textTracks")||[],t=i.getState("currentTextTrack");return e.length===0?!1:(t?i.emit("track:text",{trackId:null}):i.emit("track:text",{trackId:e[0].id}),!0)}var Jt=class{constructor(e){this.clickHandler=()=>{this.toggle()};this.api=e,this.el=ie("sp-captions","Captions",_.captionsOff),this.el.addEventListener("click",this.clickHandler)}render(){return this.el}update(){let e=this.api.getState("textTracks")||[],t=this.api.getState("currentTextTrack");if(e.length===0){this.el.style.display="none";return}this.el.style.display="",t?(le(this.el,_.captions),J(this.el,"aria-label",`Captions: ${t.label}`),this.el.classList.add("sp-captions--active")):(le(this.el,_.captionsOff),J(this.el,"aria-label","Captions"),this.el.classList.remove("sp-captions--active"))}toggle(){yn(this.api)}destroy(){this.el.removeEventListener("click",this.clickHandler),this.el.remove()}};var Zt=class{constructor(e){this.el=ie("sp-kbd-help-btn","Keyboard shortcuts",_.keyboardHelp),this.el.addEventListener("click",()=>e())}render(){return this.el}update(){}destroy(){this.el.remove()}};var jn=[{keys:"Space / K",action:"Play / pause"},{keys:"Left / Right arrow",action:"Seek 5 seconds back / forward"},{keys:"Up / Down arrow",action:"Volume up / down"},{keys:"M",action:"Toggle mute"},{keys:"F",action:"Toggle fullscreen"},{keys:"C",action:"Toggle captions",note:"Needs caption tracks. Turns the current track off, or enables the first available one."},{keys:"0-9",action:"Seek to 0-90% of the video",note:"On a live stream with DVR, seeks to the same share of the seekable window; on live without DVR, digits do nothing."},{keys:"?",action:"Show this help"},{keys:"Home / End",action:"Jump to the start / end",note:"Only while the progress bar is focused - they are progress-slider shortcuts, not player-wide ones."}];var en=class{constructor(e){this.opened=!1;this.invoker=null;this.api=e,this.el=S("div",{className:"sp-kbd-help",role:"dialog","aria-modal":"true","aria-label":"Keyboard shortcuts"}),this.panel=S("div",{className:"sp-kbd-help__panel"});let t=S("div",{className:"sp-kbd-help__header"}),n=S("span",{className:"sp-kbd-help__title"});n.textContent="Keyboard shortcuts",this.closeBtn=S("button",{className:"sp-kbd-help__close",type:"button","aria-label":"Close keyboard shortcuts"}),this.closeBtn.innerHTML=_.close,this.closeHandler=()=>this.close(),this.closeBtn.addEventListener("click",this.closeHandler),t.appendChild(n),t.appendChild(this.closeBtn),this.body=S("div",{className:"sp-kbd-help__body"}),this.renderEntries(),this.panel.appendChild(t),this.panel.appendChild(this.body),this.el.appendChild(this.panel),this.keyHandler=r=>{if(this.opened&&this.api.container.contains(document.activeElement)){if(r.key==="Escape"){r.preventDefault(),r.stopPropagation(),this.close();return}r.key==="Tab"&&(r.preventDefault(),r.stopPropagation(),this.trapTab(r.shiftKey))}}}renderEntries(){let e=S("div",{className:"sp-kbd-help__list"});for(let r of jn){let s=S("div",{className:"sp-kbd-help__row"}),a=S("span",{className:"sp-kbd-help__keys"});a.textContent=r.keys;let c=S("span",{className:"sp-kbd-help__action"});c.textContent=r.action,s.appendChild(a),s.appendChild(c),e.appendChild(s)}this.body.appendChild(e);let t=jn.filter(r=>r.note);if(t.length===0)return;let n=S("div",{className:"sp-kbd-help__notes"});for(let r of t){let s=S("p",{className:"sp-kbd-help__note"});s.textContent=`${r.keys}: ${r.note}`,n.appendChild(s)}this.body.appendChild(n)}open(e){if(this.opened)return!0;let t=document.activeElement;if(t instanceof HTMLElement){let n=t.closest('[role="dialog"], [aria-modal="true"]');if(n&&!this.el.contains(n)&&!n.contains(this.api.container))return!1}return this.opened=!0,this.invoker=e instanceof HTMLElement&&this.api.container.contains(e)?e:this.api.container,this.api.container.appendChild(this.el),document.addEventListener("keydown",this.keyHandler),this.closeBtn.focus(),!0}close(e=!0){if(!this.opened)return;this.opened=!1,document.removeEventListener("keydown",this.keyHandler),this.el.remove();let t=this.invoker;if(this.invoker=null,!e)return;let n=t?.isConnected?t:this.api.container;n.isConnected&&(n.focus(),document.activeElement!==n&&this.api.container.isConnected&&this.api.container.focus())}isOpen(){return this.opened}trapTab(e){let t=Array.from(this.el.querySelectorAll("button, [href], [tabindex]")).filter(s=>!(s instanceof HTMLButtonElement&&s.disabled));if(t.length===0)return;let n=t.indexOf(document.activeElement);(e?t[(n<=0?t.length:n)-1]:t[(n+1)%t.length]).focus()}destroy(){this.close(!1),this.closeBtn.removeEventListener("click",this.closeHandler)}};var Ms='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/><line x1="2" y1="2" x2="22" y2="22" stroke="currentColor" stroke-width="2"/></svg>',tn=class{constructor(e){this.api=e,this.el=S("div",{className:"sp-bandwidth-indicator"}),this.el.innerHTML=Ms,this.el.setAttribute("aria-label","Bandwidth is limiting video quality"),this.el.setAttribute("title","Bandwidth is limiting video quality"),this.el.style.display="none"}render(){return this.el}update(){let e=this.api.getState("bandwidth"),t=this.api.getState("qualities");if(!e||!t||t.length===0){this.el.style.display="none";return}let n=Math.max(...t.map(r=>r.bitrate));n>0&&e<n?this.el.style.display="":this.el.style.display="none"}destroy(){this.el.remove()}};var nn=class{constructor(e){this.api=e;this.isOpen=!1;this.toggleHandler=()=>{this.isOpen?this.close():this.open()};this.el=S("div",{className:"sp-overflow"}),this.btn=ie("sp-overflow__btn","More controls",_.more),this.btn.setAttribute("aria-haspopup","true"),this.btn.setAttribute("aria-expanded","false"),this.btn.addEventListener("click",this.toggleHandler),this.panel=S("div",{className:"sp-overflow-tray",role:"group","aria-label":"More controls"}),this.el.appendChild(this.btn),this.el.appendChild(this.panel),this.el.style.display="none",this.closeHandler=t=>{this.el.contains(t.target)||this.close()},document.addEventListener("click",this.closeHandler),this.keyHandler=t=>{!this.isOpen||t.key!=="Escape"||(t.preventDefault(),t.stopPropagation(),this.close(),this.btn.focus())},document.addEventListener("keydown",this.keyHandler)}render(){return this.el}update(){}adopt(e){this.panel.appendChild(e),this.syncVisibility()}release(e){return e.parentNode===this.panel&&this.panel.removeChild(e),this.syncVisibility(),e}holds(e){return e.parentNode===this.panel}open(){this.isOpen||(this.isOpen=!0,this.panel.classList.add("sp-overflow-tray--open"),this.btn.setAttribute("aria-expanded","true"))}close(){this.isOpen&&(this.isOpen=!1,this.panel.classList.remove("sp-overflow-tray--open"),this.btn.setAttribute("aria-expanded","false"))}isMenuOpen(){return this.isOpen}syncVisibility(){let e=Array.from(this.panel.children).some(t=>t.style.display!=="none");this.el.style.display=e?"":"none",!e&&this.isOpen&&this.close()}refresh(){this.syncVisibility()}destroy(){document.removeEventListener("click",this.closeHandler),document.removeEventListener("keydown",this.keyHandler),this.btn.removeEventListener("click",this.toggleHandler),this.el.remove(),this.api.logger.debug("Overflow tray destroyed")}};var Cs=new Map,_s=new Map,Yr=new Set;function Yn(i,e){if(e){let t=_s.get(e)?.get(i);if(t)return t}return Cs.get(i)??null}function Xr(i){return Yr.add(i),()=>{Yr.delete(i)}}var Jr=typeof __PKG_VERSION__<"u"?__PKG_VERSION__:"0.0.0-dev";var Xn=[32,32,32],Zr=4.5,As=`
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
  yellow:ffff00 yellowgreen:9acd32`,ei;function Rs(i){return ei??(ei=new Map(As.trim().split(/\s+/).map(e=>e.split(":")))),ei.get(i)}var Hs=/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?%?$/;function ti(i,e){if(!Hs.test(i))return null;let t=i.endsWith("%")?parseFloat(i)/100*e:parseFloat(i);return Math.min(e,Math.max(0,t))}function ni(i){let e=/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(i)?.[1];if(!e)return null;let t=e.length<=4?e.split("").map(r=>r+r).join(""):e,n=t.length===8?parseInt(t.slice(6,8),16)/255:1;return[[parseInt(t.slice(0,2),16),parseInt(t.slice(2,4),16),parseInt(t.slice(4,6),16)],n]}function Ds(i){let e=/^rgba?\(([^()]*)\)$/.exec(i)?.[1]?.trim();if(!e)return null;let t,n;if(e.includes(","))t=e.split(",").map(a=>a.trim()),t.length===4&&(n=t.pop());else{let[a="",c,...l]=e.split("/").map(d=>d.trim());if(l.length||c==="")return null;t=a.split(/\s+/),n=c}if(t.length!==3)return null;let r=t.map(a=>ti(a,255)),s=n===void 0?1:ti(n,1);return r.some(a=>a===null)||s===null?null:[r.map(a=>Math.round(a)),s]}function Is(i,e){let t=i.trim().toLowerCase(),n=Rs(t),r=n?ni(`#${n}`):ni(t)??Ds(t);if(!r)return null;let[s,a]=r;return a<=0?null:a>=1?s:s.map((c,l)=>Math.round(c*a+e[l]*(1-a)))}function bn([i,e,t]){let[n,r,s]=[i,e,t].map(a=>{let c=a/255;return c<=.03928?c/12.92:Math.pow((c+.055)/1.055,2.4)});return .2126*n+.7152*r+.0722*s}function ri(i,e){let t=Math.max(bn(i),bn(e)),n=Math.min(bn(i),bn(e));return(t+.05)/(n+.05)}function Ns(i,e){return i.map(t=>Math.round(t+(255-t)*e))}function ii(i){return`#${i.map(e=>e.toString(16).padStart(2,"0")).join("")}`}function Jn(i){let e=Is(i,Xn);if(!e)return i;if(ri(e,Xn)>=Zr)return ii(e);for(let t=.04;t<=1;t+=.04){let n=Ns(e,t);if(ri(n,Xn)>=Zr)return ii(n)}return"#ffffff"}var Os=["play","skip-backward","skip-forward","volume","time","live-indicator","bandwidth-indicator","spacer","settings","captions","chromecast","airplay","pip","fullscreen"],Fs="sp-ui-styles",Bs=3e3,Vs=new Set([" ","Enter"]),Us=new Set(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End","PageUp","PageDown"]),zs=48,si=64,$s=44,ai=24,oi=4,Ks=100,qs=16,Ws=56,Gs=120,li=1500;function ui(i={}){let e,t=null,n=null,r=null,s=null,a=null,c=null,l=null,d=[],E=null,A=null,I=null,w=null,k=null,z=null,B=null,Z=!0,b=null,$=null,ee=[],K=null,W=null,v=null,V=null,G=null,H=ai,ue=oi,he=si,M=null,R=!0,D=!1,Q=!1,se=new Set,we=null,ve=i.controls||Os,fe=i.hideDelay??Bs,ge=i.bigPlayButton!==!1,xe=i.keyboard!==!1,Pe=i.responsive!==!1;Pe&&qn(ve,i.priority);let Ue=()=>{for(let y of d){let N=y;typeof N.close=="function"&&N.close(!1)}let f=document.activeElement instanceof HTMLElement?document.activeElement:null;return W?.open(f)??!1},ot=f=>{switch(f){case"play":return new Bt(e);case"skip-backward":return new Et(e,"backward");case"skip-forward":return new Et(e,"forward");case"volume":return new Kt(e);case"progress":return null;case"time":return new $t(e);case"live-indicator":return new qt(e);case"bandwidth-indicator":return new tn(e);case"quality":return new Wt(e);case"settings":return new Xt(e);case"captions":return new Jt(e);case"chromecast":return new bt(e,"chromecast");case"airplay":return new bt(e,"airplay");case"pip":return new Gt(e);case"fullscreen":return new Qt(e);case"spacer":return new jt;case"keyboard-help":return xe?new Zt(Ue):null;default:{let y=Yn(f,e.container);if(y)try{return y(e)}catch(N){return e.logger.error(`Control factory for "${f}" threw`,{error:N}),null}return se.add(f),e.logger.debug(`No control registered for slot "${f}" yet`),null}}},Oe=()=>{we=null;for(let f of se)e.logger.warn(`Control slot "${f}" has no registered control after ${li}ms - is the plugin installed?`);se.clear()},Le=()=>{if(!t)return;se.clear();let f=new Map(mn(ve,i.priority).map(y=>[y.id,y]));for(let y of ve){let N=ot(y);if(!N)continue;d.push(N);let F=N.render();t.appendChild(F);let x=f.get(y),O={slot:y,control:N,el:F,rank:x?.rank??"never",exit:x?.exit??"overflow",width:-1};ee.push(O),y==="time"&&(K=O)}Pe&&($=new nn(e),d.push($),t.appendChild($.render()),pe())},pe=()=>{if(!t||!$)return;let f=$.render(),y=ee.find(F=>F.slot==="fullscreen"),N=y&&y.el.parentNode===t?y.el:null;if(N){f.nextSibling!==N&&t.insertBefore(f,N);return}t.lastChild!==f&&t.appendChild(f)},Me=()=>{let f="";for(let y of ee)f+=y.el.style.display==="none"?"0":"1";return`${f}:${K?.el.textContent?.length??0}`},Ce=f=>{if(!t||!$)return;let y=new Set(f.overflow),N=new Set(f.hidden);for(let F of ee)if(F.slot!=="spacer"){if(N.has(F.slot)){$.holds(F.el)&&lt(F),F.el.classList.add("sp-control--collapsed");continue}F.el.classList.remove("sp-control--collapsed"),y.has(F.slot)?$.holds(F.el)||$.adopt(F.el):$.holds(F.el)&&lt(F)}$.refresh(),pe()},lt=f=>{if(!t||!$)return;let y=$.release(f.el),N=$.render(),F=N.parentNode===t?N:null;for(let x=ee.indexOf(f)+1;x<ee.length;x++)if(ee[x].el.parentNode===t){F=ee[x].el;break}t.insertBefore(y,F)},wt=f=>{if(f.slot!=="volume")return 0;let y=f.el.querySelector(".sp-volume__slider-wrap");return y?y.getBoundingClientRect().width:0},St=f=>f.slot==="volume"?he:0,Fe=f=>{let y=getComputedStyle(f),N=parseFloat(y.paddingLeft),F=parseFloat(y.paddingRight),x=parseFloat(y.columnGap||y.gap),O=parseFloat(y.getPropertyValue("--sp-volume-slider-width"));H=Number.isFinite(N)&&Number.isFinite(F)?N+F:ai,ue=Number.isFinite(x)?x:oi,he=Number.isFinite(O)?O:si},Te=()=>{if(!Pe||!t||!$||t.clientWidth===0)return;Fe(t);let f=ee.filter(O=>O.slot==="spacer"&&O.el.style.display!=="none").length,y=t.clientWidth-H-f*ue,N=[];for(let O of ee){if(O.slot==="spacer")continue;let be=O.el.style.display!=="none";be&&O.el.parentNode===t&&!O.el.classList.contains("sp-control--collapsed")?O.width=O.el.getBoundingClientRect().width-wt(O):O.width<0&&(O.width=zs),N.push({id:O.slot,rank:O.rank,exit:O.exit,width:O.width+St(O),visible:be})}let F=$.render(),x=F.style.display==="none"?0:F.getBoundingClientRect().width;Ce(Wn(N,y,ue,x||$s)),M=Me(),R=!1},ze=()=>{Pe&&(!R&&Me()===M||Te())},ce=f=>{let y=t?.offsetHeight||Ws;e?.container?.style.setProperty("--sp-menu-max-height",`${Math.max(Gs,Math.round(f)-y-qs)}px`)},Be=()=>{t&&(d.forEach(f=>f.destroy()),d=[],ee=[],K=null,$=null,Ft(t),M=null,R=!0,Le(),ut())},Se=()=>{Q&&(Q=!1,Be())},Ze=()=>{Q||(Q=!0,queueMicrotask(Se))},ut=()=>{d.forEach(O=>O.update()),r?.update();let f=e?.getState("waiting"),y=e?.getState("seeking"),F=e?.getState("playbackState")==="loading",x=f||y&&!e?.getState("paused")||F;s?.classList.toggle("sp-buffering--visible",!!x),a?.update(),c?.update(),ze()},me=()=>{b===null&&(b=requestAnimationFrame(()=>{b=null,ut()}))},ct=()=>r?.isTimelineEditing()?!0:d.some(f=>{let y=f;return typeof y.isMenuOpen=="function"&&y.isMenuOpen()}),ke=()=>{if(Z){Ve();return}Z=!0,t?.classList.add("sp-controls--visible"),t?.classList.remove("sp-controls--hidden"),n?.classList.add("sp-gradient--visible"),r?.show(),e?.setState("controlsVisible",!0),Ve()},ye=()=>{if(!e?.getState("paused")){if(ct()){Ve();return}Z=!1,t?.classList.remove("sp-controls--visible"),t?.classList.add("sp-controls--hidden"),n?.classList.remove("sp-gradient--visible"),r?.hide(),e?.setState("controlsVisible",!1)}},Ve=()=>{E&&clearTimeout(E),E=setTimeout(ye,fe)},_e=null,Ae=f=>{_e=f.pointerType},de=f=>{_e==="touch"&&!Ge(f)&&e?.getPlugin("gestures")?.ownsTapInteraction()||ke()},Ge=f=>{let y=f?.target;return y instanceof Node?!!t?.contains(y)||!!r?.render().contains(y):!1},et=()=>{ye()},Qe=f=>f.key.length===1&&f.key>="0"&&f.key<="9"&&!f.shiftKey&&!(typeof f.getModifierState=="function"&&f.getModifierState("AltGraph")),rn=(f,y)=>{let N=e.getState("live"),F=e.getState("seekableRange");if(N){if(!F)return null;let{start:Re,end:je}=F;return!Number.isFinite(Re)||!Number.isFinite(je)||je<=Re?null:Math.min(je,Math.max(Re,Re+f/10*(je-Re)))}let x=Number(e.getState("duration")),O=y.duration,be=Number.isFinite(x)&&x>0?x:Number.isFinite(O)&&O>0?O:null;return be===null?null:Math.min(be,Math.max(0,f/10*be))},kt=f=>{if(!e.container.contains(document.activeElement)||f.defaultPrevented||f.metaKey||f.ctrlKey||f.altKey)return;let y=document.activeElement;if(y instanceof HTMLInputElement||y instanceof HTMLTextAreaElement||y instanceof HTMLSelectElement||y?.isContentEditable)return;let N=y?.getAttribute("role");if((y instanceof HTMLButtonElement||N==="button"||N==="menuitem")&&Vs.has(f.key)||N==="slider"&&Us.has(f.key)||W?.isOpen())return;if(f.key==="?"){Ue()&&f.preventDefault();return}if(f.key==="c"||f.key==="C"){yn(e)&&f.preventDefault();return}let x=e.container.querySelector("video");if(!x)return;if(Qe(f)){let Re=rn(Number(f.key),x);if(Re===null)return;f.preventDefault(),x.currentTime=Re,e.emit("playback:seeking",{time:x.currentTime}),ke();return}let O=e.getState("live"),be=e.getState("seekableRange");switch(f.key){case" ":case"k":f.preventDefault(),x.paused?x.play().catch(()=>{}):x.pause();break;case"m":f.preventDefault(),x.muted=!x.muted;break;case"f":f.preventDefault(),nt(e.container)?it(e.container).catch(()=>{}):rt(e.container).catch(()=>{});break;case"ArrowLeft":f.preventDefault(),O&&be?x.currentTime=Math.max(be.start,x.currentTime-5):x.currentTime=Math.max(0,x.currentTime-5),e.emit("playback:seeking",{time:x.currentTime}),ke();break;case"ArrowRight":f.preventDefault(),O&&be?x.currentTime=Math.min(be.end,x.currentTime+5):x.currentTime=Math.min(x.duration||0,x.currentTime+5),e.emit("playback:seeking",{time:x.currentTime}),ke();break;case"ArrowUp":f.preventDefault(),x.volume=Math.min(1,x.volume+.1),ke();break;case"ArrowDown":f.preventDefault(),x.volume=Math.max(0,x.volume-.1),ke();break}};return{id:"ui-controls",name:"UI Controls",type:"ui",version:Jr,async init(f){e=f,l=On(Fs,Gn),i.theme&&this.setTheme(i.theme);let y=e.container;if(!y){e.logger.error("UI plugin: container not found");return}getComputedStyle(y).position==="static"&&(y.style.position="relative"),y.classList.contains("sp-container")||(y.classList.add("sp-container"),D=!0);let F=e.getState("playing");n=document.createElement("div"),n.className=F?"sp-gradient":"sp-gradient sp-gradient--visible",y.appendChild(n),s=document.createElement("div"),s.className="sp-buffering",s.innerHTML=_.spinner,s.setAttribute("aria-hidden","true"),y.appendChild(s),a=new Yt(e),y.appendChild(a.render()),w=e.on("error",x=>{if(x?.fatal){let O=e.getState("error")||x;a?.show(O),me()}}),k=e.on("error:reconnecting",()=>{a?.showReconnecting(),me()}),z=e.on("error:recovered",()=>{a?.hide(),me()}),B=e.on("media:loaded",()=>{a?.hide(),me()}),ge&&(c=new Vt(e,()=>a?.isVisible()??!1),y.appendChild(c.render())),W=new en(e),r=new zt(e,{onEditingChange:x=>{x?ke():Ve()}}),y.appendChild(r.render()),F||r.show(),t=document.createElement("div"),t.className=F?"sp-controls sp-controls--hidden":"sp-controls sp-controls--visible",t.setAttribute("role","toolbar"),t.setAttribute("aria-label","Video controls"),Le(),se.size>0&&(we=setTimeout(Oe,li)),y.appendChild(t),Pe&&typeof ResizeObserver=="function"?(v=new ResizeObserver(x=>{ce(x[0]?.contentRect.height??y.clientHeight),R=!0,me()}),v.observe(y)):Pe&&typeof window<"u"&&(G=()=>{V&&clearTimeout(V),V=setTimeout(()=>{V=null,ce(y.clientHeight),R=!0,me()},Ks)},window.addEventListener("resize",G)),I=Xr((x,O)=>{ve.includes(x)&&(O&&O!==e.container||(e.logger.debug(`Control "${x}" registered after init, queuing a control bar rebuild`),Ze()))}),y.addEventListener("pointerdown",Ae,{passive:!0}),y.addEventListener("pointermove",Ae,{passive:!0}),y.addEventListener("mousemove",de),y.addEventListener("mouseenter",de),y.addEventListener("mouseleave",et),y.addEventListener("touchstart",de,{passive:!0}),y.addEventListener("click",de),xe&&document.addEventListener("keydown",kt),A=e.subscribeToState(me),ut(),y.hasAttribute("tabindex")||y.setAttribute("tabindex","0"),Z=!F,e.setState("controlsVisible",Z),F&&Ve(),e.logger.debug("UI controls plugin initialized")},async destroy(){E&&(clearTimeout(E),E=null),b!==null&&(cancelAnimationFrame(b),b=null),v?.disconnect(),v=null,G&&(window.removeEventListener("resize",G),G=null),V&&(clearTimeout(V),V=null),e?.container?.style.removeProperty("--sp-menu-max-height"),A?.(),A=null,W?.destroy(),W=null,w?.(),w=null,k?.(),k=null,z?.(),z=null,B?.(),B=null,e?.container&&(e.container.removeEventListener("pointerdown",Ae),e.container.removeEventListener("pointermove",Ae),e.container.removeEventListener("mousemove",de),e.container.removeEventListener("mouseenter",de),e.container.removeEventListener("mouseleave",et),e.container.removeEventListener("touchstart",de),e.container.removeEventListener("click",de)),xe&&document.removeEventListener("keydown",kt),I?.(),I=null,Q=!1,we&&(clearTimeout(we),we=null),se.clear(),d.forEach(f=>f.destroy()),d=[],ee=[],K=null,$=null,r?.destroy(),r=null,a?.destroy(),a=null,c?.destroy(),c=null,t?.remove(),t=null,n?.remove(),n=null,s?.remove(),s=null,l?.(),l=null,D&&(e?.container?.classList.remove("sp-container"),D=!1),e?.logger.debug("UI controls plugin destroyed")},show(){ke()},hide(){Z=!1,t?.classList.remove("sp-controls--visible"),t?.classList.add("sp-controls--hidden"),n?.classList.remove("sp-gradient--visible"),r?.hide(),e?.setState("controlsVisible",!1)},setTheme(f){let y=e?.container||document.documentElement;f.primaryColor&&y.style.setProperty("--sp-color",f.primaryColor),f.accentColor&&y.style.setProperty("--sp-accent",f.accentColor),f.accentTextColor&&y.style.setProperty("--sp-accent-text",f.accentTextColor),f.backgroundColor&&y.style.setProperty("--sp-bg",f.backgroundColor),f.controlBarHeight&&y.style.setProperty("--sp-control-height",`${f.controlBarHeight}px`),f.iconSize&&y.style.setProperty("--sp-icon-size",`${f.iconSize}px`)},getControlBar(){return t}}}async function zu(i,e){let t=e.accentColor??"#e50914",n=await In({container:i,src:e.src,poster:e.poster,plugins:[Ur(),Kr(),ui({theme:{accentColor:t,accentTextColor:Jn(t)}})]});if(n.getState().error)throw await n.destroy(),new Error("The sample failed to load");return{async play(){let r=i.querySelector("video");if(!r)throw new Error("The player has no media element");await r.play()},onFirstPlaying(r){if(n.playing){r();return}let s=n.subscribeToState(a=>{a.key==="playing"&&a.value===!0&&(s(),r())})},destroy(){return n.destroy()}}}export{zu as mountHomePlayer};
