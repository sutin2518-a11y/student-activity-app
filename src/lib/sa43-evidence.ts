/** SA-43A.2: reuse the school GAS photo endpoint; never expose Drive secrets. */
const SCRIPT="https://script.google.com/macros/s/AKfycbyh7rvOidqQd93BJ1hcbr2XTpApqBkYc-SG5V0aS76xV1njVdji9mu1vYKN1bRfv_vg/exec";
export async function uploadSocialEvidence(files:File[]):Promise<string[]>{
  if(files.length>4)throw Error("แนบหลักฐานได้ไม่เกิน 4 รูป");
  const urls:string[]=[];
  for(const file of files){
    if(!file.type.startsWith("image/")||file.size>5*1024*1024||!file.size)
      throw Error("แนบภาพได้เฉพาะไฟล์รูปไม่เกิน 5 MB ต่อภาพ");
    const data=await new Promise<string>((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(String(reader.result).split(",")[1]||"");
      reader.onerror=()=>reject(Error("อ่านภาพไม่สำเร็จ"));
      reader.readAsDataURL(file);
    });
    const response=await fetch(SCRIPT,{method:"POST",body:JSON.stringify({
      fileData:data,fileName:`volunteer_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9_.-]/g,"_")}`,mimeType:file.type,
    })});
    const body=await response.json().catch(()=>null);
    if(!response.ok||body?.status!=="success"||typeof body.url!=="string"||!/^https:\/\//.test(body.url))
      throw Error("อัปโหลดรูปหลักฐานไม่สำเร็จ จึงยังไม่บันทึกกิจกรรม");
    urls.push(body.url);
  }
  return urls;
}
