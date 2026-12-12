export const coverStorageKey=(book,id)=>book==="book"?"cover/"+id:"cover/"+book+"/"+id;
export const coverPhotoURL=(book,id)=>"/api/book/image/cover/"+id+(book==="book"?"":"?book="+encodeURIComponent(book));
