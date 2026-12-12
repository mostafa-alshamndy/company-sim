import {Filesystem,Directory,Encoding} from '@capacitor/filesystem';
import {Share} from '@capacitor/share';

// The JSON stays on the device. Android shares only to the app the player picks.
export async function shareGameSave(raw,week,fs=Filesystem,share=Share){
 if(!(await share.canShare()).value)throw Error('Share unavailable');
 const path=`company-save-export/company-sim-save-week-${week}.json`;
 const {uri}=await fs.writeFile({path,data:raw,directory:Directory.Cache,encoding:Encoding.UTF8,recursive:true});
 const {size}=await fs.stat({path,directory:Directory.Cache});
 if(size!==new TextEncoder().encode(raw).length||!uri?.startsWith('file://'))throw Error('Export verification failed');
 // Do not delete the file immediately: the chosen app may still be reading it.
 await share.share({files:[uri],dialogTitle:'شارك ملف حفظ اللعبة'});
}
