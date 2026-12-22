import Swal from "sweetalert2";

const theme = {
  confirmButtonColor:"#920d23",cancelButtonColor:"#475569",
  background:"#ffffff",color:"#172033",heightAuto:false,
  allowOutsideClick:false,reverseButtons:true
};
export async function saConfirm(message:unknown) {
  const text=String(message);
  const leave=/ยังไม่ได้บันทึก|ยังไม่บันทึก/.test(text);
  const result=await Swal.fire({
    ...theme,icon:"warning",titleText:leave?"ยังไม่ได้บันทึกข้อมูล":"ยืนยันการดำเนินการ",
    text,showCancelButton:true,focusCancel:true,
    confirmButtonText:leave?"ดำเนินการต่อ":"ยืนยัน",cancelButtonText:leave?"อยู่หน้านี้":"ยกเลิก"
  });
  return result.isConfirmed;
}
export async function saAlert(message:unknown) {
  await Swal.fire({...theme,icon:"info",titleText:"แจ้งเตือน",text:String(message),confirmButtonText:"ตกลง"});
}
