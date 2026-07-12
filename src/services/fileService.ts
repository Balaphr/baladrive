import { supabase, isConfigured } from "../supabaseClient";
import { openDB } from "./localDb";
import { extractImageMetadata } from "./exifReader";
import { requestCache, cacheKeys } from "../utils/requestCache";

export interface FileItem {
  id: string;
  user_id: string;
  folder_id: string | null;
  filename: string;
  storage_path: string;
  size: number;
  mime_type: string;
  file_category: 'photo' | 'video' | 'audio' | 'document' | 'archive' | 'other';
  is_starred: boolean;
  is_trashed: boolean;
  trashed_at?: string | null;
  tags: string[];
  shared_link_token?: string | null;
  exif_data?: any;
  created_at: string;
  blob?: Blob; // Local database only
  thumbnail_path?: string;
}

export interface FolderItem {
  id: string;
  user_id: string;
  name: string;
  parent_id: string | null;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  user_id: string;
  action: string;
  details: string;
  created_at: string;
}

// Local Object URL Cache
const objectUrlCache = new Map<string, string>();

function getObjectURL(fileId: string, blob: Blob): string {
  if (objectUrlCache.has(fileId)) {
    return objectUrlCache.get(fileId)!;
  }
  const url = URL.createObjectURL(blob);
  objectUrlCache.set(fileId, url);
  return url;
}

function revokeObjectURL(fileId: string) {
  const url = objectUrlCache.get(fileId);
  if (url) {
    URL.revokeObjectURL(url);
    objectUrlCache.delete(fileId);
  }
}

function generateAiTags(filename: string, category: string): string[] {
  try {
    const aiEnabled = localStorage.getItem("ai_mode") !== "false";
    const aiTagging = localStorage.getItem("ai_tagging") !== "false";
    if (!aiEnabled || !aiTagging) return [];
  } catch {
    return [];
  }

  const tags: string[] = ["AI Classified"];
  const name = filename.toLowerCase();
  
  if (category === "photo") {
    tags.push("Photo");
    if (name.includes("sunset") || name.includes("sun") || name.includes("dusk") || name.includes("evening")) {
      tags.push("Sunset");
      tags.push("Scenic");
    } else if (name.includes("beach") || name.includes("sea") || name.includes("ocean") || name.includes("water") || name.includes("coast")) {
      tags.push("Beach");
      tags.push("Nature");
    } else if (name.includes("trip") || name.includes("travel") || name.includes("vacation") || name.includes("holiday")) {
      tags.push("Travel");
      tags.push("Adventure");
    } else if (name.includes("selfie") || name.includes("me") || name.includes("face") || name.includes("portrait")) {
      tags.push("Portrait");
      tags.push("Person");
    } else {
      tags.push("Capture");
    }
  } else if (category === "document") {
    tags.push("Document");
    if (name.includes("resume") || name.includes("cv") || name.includes("portfolio")) {
      tags.push("Career");
      tags.push("Professional");
    } else if (name.includes("tax") || name.includes("invoice") || name.includes("bill") || name.includes("receipt") || name.includes("finance")) {
      tags.push("Finance");
      tags.push("Official");
    } else if (name.includes("note") || name.includes("todo") || name.includes("list") || name.includes("draft")) {
      tags.push("Notes");
      tags.push("Personal");
    } else {
      tags.push("Archive");
    }
  } else if (category === "audio") {
    tags.push("Audio");
    if (name.includes("song") || name.includes("track") || name.includes("music") || name.includes("beat")) {
      tags.push("Music");
      tags.push("Melody");
    } else if (name.includes("recording") || name.includes("voice") || name.includes("memo") || name.includes("speech")) {
      tags.push("Voice Memo");
      tags.push("Speech");
    }
  } else if (category === "video") {
    tags.push("Video");
    tags.push("Clips");
  }
  
  return tags;
}

export function getFileCategory(mimeType: string, filename: string): FileItem['file_category'] {
  const mime = mimeType.toLowerCase();
  const ext = filename.split('.').pop()?.toLowerCase() || '';

  if (mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'svg', 'raw'].includes(ext)) {
    return 'photo';
  }
  if (mime.startsWith('video/') || ['mp4', 'mov', 'avi', 'mkv', 'webm', '3gp'].includes(ext)) {
    return 'video';
  }
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'aac', 'flac', 'm4a', 'ogg'].includes(ext)) {
    return 'audio';
  }
  if (
    mime.includes('pdf') ||
    mime.includes('document') ||
    mime.includes('sheet') ||
    mime.includes('presentation') ||
    mime.startsWith('text/') ||
    ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'rtf', 'csv', 'md'].includes(ext)
  ) {
    return 'document';
  }
  if (
    mime.includes('zip') ||
    mime.includes('rar') ||
    mime.includes('tar') ||
    mime.includes('compressed') ||
    ['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)
  ) {
    return 'archive';
  }
  return 'other';
}

export const fileService = {
  // 1. Fetch non-trashed files in folder
  async getFiles(userId: string, folderId: string | null = null, categoryFilter?: string): Promise<FileItem[]> {
    const cacheKey = categoryFilter 
      ? `files:${userId}:cat:${categoryFilter}`
      : cacheKeys.files(userId, folderId);
    
    return requestCache.dedup(cacheKey, async () => {
    if (isConfigured) {
      let query = supabase
        .from("files")
        .select("*")
        .eq("user_id", userId)
        .eq("is_trashed", false);

      if (folderId) {
        query = query.eq("folder_id", folderId);
      } else if (categoryFilter) {
        query = query.eq("file_category", categoryFilter);
      } else {
        query = query.is("folder_id", null);
      }

      const { data, error } = await query.order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []).map(f => ({ ...f, thumbnail_path: f.storage_path }));
    } else {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction("files", "readonly");
        const store = transaction.objectStore("files");
        const request = store.getAll();

        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const allFiles: FileItem[] = request.result || [];
          const filtered = allFiles
            .filter(f => f.user_id === userId && !f.is_trashed)
            .filter(f => {
              if (categoryFilter) {
                return f.file_category === categoryFilter;
              }
              return f.folder_id === folderId;
            })
            .map(f => {
              const url = f.blob ? getObjectURL(f.id, f.blob) : "";
              return {
                ...f,
                storage_path: url,
                thumbnail_path: url
              };
            });

          filtered.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
          resolve(filtered);
        };
      });
    }
  }, 60 * 1000); // 1 minute TTL
  },


  // 2. Fetch trashed files
  async getTrashedFiles(userId: string): Promise<FileItem[]> {
    return requestCache.dedup(cacheKeys.trashed(userId), async () => {
    if (isConfigured) {
      const { data, error } = await supabase
        .from("files")
        .select("*")
        .eq("user_id", userId)
        .eq("is_trashed", true)
        .order("trashed_at", { ascending: false });

      if (error) throw error;
      return (data || []).map(f => ({ ...f, thumbnail_path: f.storage_path }));
    } else {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction("files", "readonly");
        const store = transaction.objectStore("files");
        const request = store.getAll();

        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const allFiles: FileItem[] = request.result || [];
          const filtered = allFiles
            .filter(f => f.user_id === userId && f.is_trashed)
            .map(f => {
              const url = f.blob ? getObjectURL(f.id, f.blob) : "";
              return {
                ...f,
                storage_path: url,
                thumbnail_path: url
              };
            });

          filtered.sort((a, b) => {
            const tA = a.trashed_at ? new Date(a.trashed_at).getTime() : 0;
            const tB = b.trashed_at ? new Date(b.trashed_at).getTime() : 0;
            return tB - tA;
          });
          resolve(filtered);
        };
      });
    }
  }, 60 * 1000);
  },


  // 3. Fetch starred files
  async getStarredFiles(userId: string): Promise<FileItem[]> {
    if (isConfigured) {
      const { data, error } = await supabase
        .from("files")
        .select("*")
        .eq("user_id", userId)
        .eq("is_starred", true)
        .eq("is_trashed", false)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data || []).map(f => ({ ...f, thumbnail_path: f.storage_path }));
    } else {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction("files", "readonly");
        const store = transaction.objectStore("files");
        const request = store.getAll();

        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const allFiles: FileItem[] = request.result || [];
          const filtered = allFiles
            .filter(f => f.user_id === userId && f.is_starred && !f.is_trashed)
            .map(f => {
              const url = f.blob ? getObjectURL(f.id, f.blob) : "";
              return {
                ...f,
                storage_path: url,
                thumbnail_path: url
              };
            });

          filtered.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
          resolve(filtered);
        };
      });
    }
  },

  // 4. Fetch Folders
  async getFolders(userId: string, parentId: string | null = null): Promise<FolderItem[]> {
    return requestCache.dedup(cacheKeys.folders(userId, parentId), async () => {
    if (isConfigured) {
      let query = supabase
        .from("folders")
        .select("*")
        .eq("user_id", userId);

      if (parentId) {
        query = query.eq("parent_id", parentId);
      } else {
        query = query.is("parent_id", null);
      }

      const { data, error } = await query.order("name", { ascending: true });
      if (error) throw error;
      return data || [];
    } else {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction("folders", "readonly");
        const store = transaction.objectStore("folders");
        const request = store.getAll();

        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const allFolders: FolderItem[] = request.result || [];
          const filtered = allFolders.filter(f => f.user_id === userId && f.parent_id === parentId);
          filtered.sort((a, b) => a.name.localeCompare(b.name));
          resolve(filtered);
        };
      });
    }
  }, 60 * 1000);
  },


  // 5. Create Folder
  async createFolder(userId: string, name: string, parentId: string | null): Promise<FolderItem> {
    if (isConfigured) {
      const { data, error } = await supabase
        .from("folders")
        .insert({ user_id: userId, name: name.trim(), parent_id: parentId })
        .select()
        .single();

      if (error) throw error;
      await this.addActivityLog(userId, "create_folder", `Created folder "${name}"`);
      return data;
    } else {
      const db = await openDB();
      const newFolder: FolderItem = {
        id: "fld_" + Math.random().toString(36).substring(2, 15),
        user_id: userId,
        name: name.trim(),
        parent_id: parentId,
        created_at: new Date().toISOString()
      };

      return new Promise((resolve, reject) => {
        const transaction = db.transaction("folders", "readwrite");
        const store = transaction.objectStore("folders");
        const request = store.add(newFolder);

        request.onerror = () => reject(request.error);
        request.onsuccess = async () => {
          await this.addActivityLog(userId, "create_folder", `Created folder "${name}"`);
          resolve(newFolder);
        };
      });
    }
  },

  // 6. Rename Folder
  async renameFolder(userId: string, folderId: string, newName: string): Promise<void> {
    if (isConfigured) {
      const { error } = await supabase
        .from("folders")
        .update({ name: newName.trim() })
        .eq("id", folderId)
        .eq("user_id", userId);

      if (error) throw error;
      await this.addActivityLog(userId, "rename_folder", `Renamed folder to "${newName}"`);
    } else {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction("folders", "readwrite");
        const store = transaction.objectStore("folders");
        const getRequest = store.get(folderId);

        getRequest.onsuccess = () => {
          const folder = getRequest.result;
          if (!folder) return reject(new Error("Folder not found"));
          folder.name = newName.trim();
          
          const updateRequest = store.put(folder);
          updateRequest.onsuccess = async () => {
            await this.addActivityLog(userId, "rename_folder", `Renamed folder to "${newName}"`);
            resolve();
          };
        };
      });
    }
  },

  // 7. Delete Folder
  async deleteFolder(userId: string, folderId: string): Promise<void> {
    if (isConfigured) {
      const { error } = await supabase
        .from("folders")
        .delete()
        .eq("id", folderId)
        .eq("user_id", userId);

      if (error) throw error;
      await this.addActivityLog(userId, "delete_folder", `Deleted a folder`);
    } else {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(["folders", "files"], "readwrite");
        
        const folderStore = transaction.objectStore("folders");
        folderStore.delete(folderId);

        const fileStore = transaction.objectStore("files");
        const filesRequest = fileStore.getAll();
        filesRequest.onsuccess = () => {
          const allFiles = filesRequest.result || [];
          allFiles.forEach((file: any) => {
            if (file.folder_id === folderId) {
              revokeObjectURL(file.id);
              fileStore.delete(file.id);
            }
          });
        };

        transaction.oncomplete = async () => {
          await this.addActivityLog(userId, "delete_folder", `Deleted folder and all contents`);
          resolve();
        };
        transaction.onerror = () => reject(transaction.error);
      });
    }
  },

  // 8. Upload File
  async uploadFile(
    userId: string,
    folderId: string | null,
    file: File,
    onProgress?: (progress: number) => void
  ): Promise<FileItem> {
    const category = getFileCategory(file.type, file.name);

    if (isConfigured) {
      // Supabase storage bucket mode
      let dupQuery = supabase
        .from("files")
        .select("filename")
        .eq("user_id", userId)
        .eq("filename", file.name)
        .eq("size", file.size)
        .eq("is_trashed", false);

      if (folderId) {
        dupQuery = dupQuery.eq("folder_id", folderId);
      } else {
        dupQuery = dupQuery.is("folder_id", null);
      }

      const { data: dupData } = await dupQuery;
      let uploadName = file.name;

      if (dupData && dupData.length > 0) {
        const nameParts = file.name.split(".");
        const ext = nameParts.pop();
        const base = nameParts.join(".");
        uploadName = `${base} (Copy).${ext}`;
      }

      if (onProgress) onProgress(20);

      const storagePath = `${userId}/${Date.now()}-${uploadName}`;
      const { error: uploadError } = await supabase.storage
        .from("novadrive")
        .upload(storagePath, file, {
          cacheControl: "3600",
          upsert: false
        });

      if (uploadError) throw uploadError;
      if (onProgress) onProgress(60);

      const { data: { publicUrl } } = supabase.storage
        .from("novadrive")
        .getPublicUrl(storagePath);

      let exif: any = {};
      if (category === "photo") {
        try {
          exif = await extractImageMetadata(file);
        } catch (e) {
          console.warn("Failed EXIF:", e);
        }
      }

      const newRecord = {
        user_id: userId,
        folder_id: folderId,
        filename: uploadName,
        storage_path: publicUrl,
        size: file.size,
        mime_type: file.type,
        file_category: category,
        is_starred: false,
        is_trashed: false,
        exif_data: exif,
        tags: generateAiTags(uploadName, category)
      };

      const { data, error: insertError } = await supabase
        .from("files")
        .insert(newRecord)
        .select()
        .single();

      if (insertError) throw insertError;

      // Update storage used in profile
      try {
        const { data: profile } = await supabase
          .from("profiles")
          .select("storage_used")
          .eq("id", userId)
          .single();

        const newUsed = (profile?.storage_used || 0) + file.size;
        await supabase
          .from("profiles")
          .update({ storage_used: newUsed })
          .eq("id", userId);
      } catch {}

      await this.addActivityLog(userId, "upload_file", `Uploaded file "${uploadName}"`);
      if (onProgress) onProgress(100);

      return {
        ...data,
        thumbnail_path: data.storage_path
      };
    } else {
      // Local IndexedDB Mode
      const db = await openDB();
      if (onProgress) onProgress(20);

      const existingFiles: FileItem[] = await new Promise((res, rej) => {
        const tx = db.transaction("files", "readonly");
        const req = tx.objectStore("files").getAll();
        req.onsuccess = () => res(req.result || []);
        req.onerror = () => rej(req.error);
      });

      const dup = existingFiles.find(
        f => f.user_id === userId && f.folder_id === folderId && f.filename === file.name && f.size === file.size && !f.is_trashed
      );

      let uploadName = file.name;
      if (dup) {
        const parts = file.name.split(".");
        const ext = parts.pop();
        const base = parts.join(".");
        uploadName = `${base} (Copy).${ext}`;
      }

      if (onProgress) onProgress(60);

      const fileId = "fil_" + Math.random().toString(36).substring(2, 15);
      const newRecord: FileItem = {
        id: fileId,
        user_id: userId,
        folder_id: folderId,
        filename: uploadName,
        storage_path: "",
        size: file.size,
        mime_type: file.type,
        file_category: category,
        is_starred: false,
        is_trashed: false,
        tags: generateAiTags(uploadName, category),
        created_at: new Date().toISOString(),
        blob: file
      };

      return new Promise((resolve, reject) => {
        const transaction = db.transaction(["files", "activity_logs"], "readwrite");
        
        const fileStore = transaction.objectStore("files");
        fileStore.add(newRecord);

        const logsStore = transaction.objectStore("activity_logs");
        const logId = "log_" + Math.random().toString(36).substring(2, 15);
        logsStore.add({
          id: logId,
          user_id: userId,
          action: "upload_file",
          details: `Uploaded file "${uploadName}"`,
          created_at: new Date().toISOString()
        });

        transaction.oncomplete = () => {
          if (onProgress) onProgress(100);
          const url = getObjectURL(fileId, file);
          resolve({
            ...newRecord,
            storage_path: url,
            thumbnail_path: url
          });
        };
        transaction.onerror = () => reject(transaction.error);
      });
    }
  },

  // 9. Rename File
  async renameFile(userId: string, fileId: string, newName: string): Promise<void> {
    if (isConfigured) {
      const { error } = await supabase
        .from("files")
        .update({ filename: newName.trim() })
        .eq("id", fileId)
        .eq("user_id", userId);

      if (error) throw error;
      await this.addActivityLog(userId, "rename_file", `Renamed file to "${newName}"`);
    } else {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction("files", "readwrite");
        const store = transaction.objectStore("files");
        const getRequest = store.get(fileId);

        getRequest.onsuccess = () => {
          const file = getRequest.result;
          if (!file) return reject(new Error("File not found"));
          file.filename = newName.trim();
          store.put(file);
        };

        transaction.oncomplete = async () => {
          await this.addActivityLog(userId, "rename_file", `Renamed file to "${newName}"`);
          resolve();
        };
        transaction.onerror = () => reject(transaction.error);
      });
    }
  },

  // 10. Star / Unstar File
  async toggleStar(userId: string, fileId: string, isStarred: boolean): Promise<void> {
    if (isConfigured) {
      const { error } = await supabase
        .from("files")
        .update({ is_starred: isStarred })
        .eq("id", fileId)
        .eq("user_id", userId);

      if (error) throw error;
    } else {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction("files", "readwrite");
        const store = transaction.objectStore("files");
        const getRequest = store.get(fileId);

        getRequest.onsuccess = () => {
          const file = getRequest.result;
          if (file) {
            file.is_starred = isStarred;
            store.put(file);
          }
        };

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      });
    }
  },

  // 11. Move to Trash / Restore
  async trashFile(userId: string, fileId: string, isTrashed: boolean): Promise<void> {
    if (isConfigured) {
      const updates = isTrashed 
        ? { is_trashed: true, trashed_at: new Date().toISOString() }
        : { is_trashed: false, trashed_at: null };

      const { error } = await supabase
        .from("files")
        .update(updates)
        .eq("id", fileId)
        .eq("user_id", userId);

      if (error) throw error;

      await this.addActivityLog(
        userId, 
        isTrashed ? "trash_file" : "restore_file", 
        isTrashed ? "Moved file to trash" : "Restored file from trash"
      );
    } else {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction("files", "readwrite");
        const store = transaction.objectStore("files");
        const getRequest = store.get(fileId);

        getRequest.onsuccess = () => {
          const file = getRequest.result;
          if (file) {
            file.is_trashed = isTrashed;
            file.trashed_at = isTrashed ? new Date().toISOString() : null;
            store.put(file);
          }
        };

        transaction.oncomplete = async () => {
          await this.addActivityLog(
            userId, 
            isTrashed ? "trash_file" : "restore_file", 
            isTrashed ? "Moved file to trash" : "Restored file from trash"
          );
          resolve();
        };
        transaction.onerror = () => reject(transaction.error);
      });
    }
  },

  // 12. Permanent Delete File
  async deleteFilePermanently(userId: string, file: FileItem): Promise<void> {
    if (isConfigured) {
      const pathParts = file.storage_path.split("/storage/v1/object/public/novadrive/");
      const relativePath = pathParts.length > 1 ? pathParts[1] : null;

      if (relativePath) {
        await supabase.storage.from("novadrive").remove([relativePath]);
      }

      const { error } = await supabase
        .from("files")
        .delete()
        .eq("id", file.id)
        .eq("user_id", userId);

      if (error) throw error;

      try {
        const { data: profile } = await supabase
          .from("profiles")
          .select("storage_used")
          .eq("id", userId)
          .single();

        const newUsed = Math.max(0, (profile?.storage_used || 0) - file.size);
        await supabase
          .from("profiles")
          .update({ storage_used: newUsed })
          .eq("id", userId);
      } catch {}

      await this.addActivityLog(userId, "delete_permanent", `Permanently deleted file "${file.filename}"`);
    } else {
      const db = await openDB();
      revokeObjectURL(file.id);

      return new Promise((resolve, reject) => {
        const transaction = db.transaction("files", "readwrite");
        const store = transaction.objectStore("files");
        store.delete(file.id);

        transaction.oncomplete = async () => {
          await this.addActivityLog(userId, "delete_permanent", `Permanently deleted file "${file.filename}"`);
          resolve();
        };
        transaction.onerror = () => reject(transaction.error);
      });
    }
  },

  // 13. Copy File
  async copyFile(userId: string, file: FileItem, destinationFolderId: string | null): Promise<void> {
    if (isConfigured) {
      const pathParts = file.storage_path.split("/storage/v1/object/public/novadrive/");
      const relativePath = pathParts.length > 1 ? pathParts[1] : null;
      if (!relativePath) throw new Error("Invalid path");

      const { data: fileData, error: downloadError } = await supabase.storage
        .from("novadrive")
        .download(relativePath);

      if (downloadError) throw downloadError;

      const newStoragePath = `${userId}/${Date.now()}-copy-${file.filename}`;
      const { error: uploadError } = await supabase.storage
        .from("novadrive")
        .upload(newStoragePath, fileData, {
          cacheControl: "3600",
          upsert: false
        });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from("novadrive")
        .getPublicUrl(newStoragePath);

      const newRecord = {
        user_id: userId,
        folder_id: destinationFolderId,
        filename: `Copy of ${file.filename}`,
        storage_path: publicUrl,
        size: file.size,
        mime_type: file.mime_type,
        file_category: file.file_category,
        is_starred: false,
        is_trashed: false,
        exif_data: file.exif_data,
        tags: file.tags
      };

      const { error: insertError } = await supabase.from("files").insert(newRecord);
      if (insertError) throw insertError;

      try {
        const { data: profile } = await supabase
          .from("profiles")
          .select("storage_used")
          .eq("id", userId)
          .single();

        const newUsed = (profile?.storage_used || 0) + file.size;
        await supabase.from("profiles").update({ storage_used: newUsed }).eq("id", userId);
      } catch {}

      await this.addActivityLog(userId, "copy_file", `Copied file "${file.filename}"`);
    } else {
      const db = await openDB();
      const rawFile: FileItem = await new Promise((res, rej) => {
        const tx = db.transaction("files", "readonly");
        const req = tx.objectStore("files").get(file.id);
        req.onsuccess = () => res(req.result);
        req.onerror = () => rej(req.error);
      });

      if (!rawFile || !rawFile.blob) throw new Error("File not found");

      const copyId = "fil_" + Math.random().toString(36).substring(2, 15);
      const newRecord: FileItem = {
        id: copyId,
        user_id: userId,
        folder_id: destinationFolderId,
        filename: `Copy of ${file.filename}`,
        storage_path: "",
        size: file.size,
        mime_type: file.mime_type,
        file_category: file.file_category,
        is_starred: false,
        is_trashed: false,
        tags: file.tags,
        created_at: new Date().toISOString(),
        blob: rawFile.blob
      };

      return new Promise((resolve, reject) => {
        const transaction = db.transaction("files", "readwrite");
        const store = transaction.objectStore("files");
        store.add(newRecord);

        transaction.oncomplete = async () => {
          await this.addActivityLog(userId, "copy_file", `Copied file "${file.filename}"`);
          resolve();
        };
        transaction.onerror = () => reject(transaction.error);
      });
    }
  },

  // 14. Move File
  async moveFile(userId: string, fileId: string, destinationFolderId: string | null): Promise<void> {
    if (isConfigured) {
      const { error } = await supabase
        .from("files")
        .update({ folder_id: destinationFolderId })
        .eq("id", fileId)
        .eq("user_id", userId);

      if (error) throw error;
      await this.addActivityLog(userId, "move_file", "Moved file to another folder");
    } else {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction("files", "readwrite");
        const store = transaction.objectStore("files");
        const getRequest = store.get(fileId);

        getRequest.onsuccess = () => {
          const file = getRequest.result;
          if (file) {
            file.folder_id = destinationFolderId;
            store.put(file);
          }
        };

        transaction.oncomplete = async () => {
          await this.addActivityLog(userId, "move_file", "Moved file to another folder");
          resolve();
        };
        transaction.onerror = () => reject(transaction.error);
      });
    }
  },

  // 15. Update Tags
  async updateTags(userId: string, fileId: string, tags: string[]): Promise<void> {
    if (isConfigured) {
      const { error } = await supabase
        .from("files")
        .update({ tags })
        .eq("id", fileId)
        .eq("user_id", userId);

      if (error) throw error;
    } else {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction("files", "readwrite");
        const store = transaction.objectStore("files");
        const getRequest = store.get(fileId);

        getRequest.onsuccess = () => {
          const file = getRequest.result;
          if (file) {
            file.tags = tags;
            store.put(file);
          }
        };

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      });
    }
  },

  // 16. Share via Link
  async generateShareLink(userId: string, fileId: string): Promise<string> {
    const token = "sh_" + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);

    if (isConfigured) {
      const { error } = await supabase
        .from("files")
        .update({ shared_link_token: token })
        .eq("id", fileId)
        .eq("user_id", userId);

      if (error) throw error;
      await this.addActivityLog(userId, "share_file", "Shared file via link");
      return token;
    } else {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction("files", "readwrite");
        const store = transaction.objectStore("files");
        const getRequest = store.get(fileId);

        getRequest.onsuccess = () => {
          const file = getRequest.result;
          if (file) {
            file.shared_link_token = token;
            store.put(file);
          }
        };

        transaction.oncomplete = async () => {
          await this.addActivityLog(userId, "share_file", "Shared file via link");
          resolve(token);
        };
        transaction.onerror = () => reject(transaction.error);
      });
    }
  },

  // 17. Revoke Share link
  async revokeShareLink(userId: string, fileId: string): Promise<void> {
    if (isConfigured) {
      const { error } = await supabase
        .from("files")
        .update({ shared_link_token: null })
        .eq("id", fileId)
        .eq("user_id", userId);

      if (error) throw error;
    } else {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction("files", "readwrite");
        const store = transaction.objectStore("files");
        const getRequest = store.get(fileId);

        getRequest.onsuccess = () => {
          const file = getRequest.result;
          if (file) {
            file.shared_link_token = null;
            store.put(file);
          }
        };

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      });
    }
  },

  // 18. Read Shared File
  async getSharedFile(token: string): Promise<FileItem> {
    if (isConfigured) {
      const { data, error } = await supabase
        .from("files")
        .select("*")
        .eq("shared_link_token", token)
        .single();

      if (error) throw error;
      return {
        ...data,
        thumbnail_path: data.storage_path
      };
    } else {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction("files", "readonly");
        const store = transaction.objectStore("files");
        const request = store.getAll();

        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const list: FileItem[] = request.result || [];
          const match = list.find(f => f.shared_link_token === token);
          if (!match) return reject(new Error("Link revoked or invalid"));

          const url = match.blob ? getObjectURL(match.id, match.blob) : "";
          resolve({
            ...match,
            storage_path: url,
            thumbnail_path: url
          });
        };
      });
    }
  },

  // 19. Storage stats
  async getStorageStats(userId: string): Promise<{ used: number; limit: number; fileCount: number; categoryBreakdown: Record<string, number> }> {
    return requestCache.dedup(cacheKeys.storage(userId), async () => {
    const localLimit = localStorage.getItem(`local_limit_${userId}`);
    const defaultLimit = localLimit ? Number(localLimit) : 10 * 1024 * 1024 * 1024; // 10 GB default

    if (isConfigured) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("storage_used, storage_limit")
        .eq("id", userId)
        .single();

      const { data: files } = await supabase
        .from("files")
        .select("size, file_category")
        .eq("user_id", userId)
        .eq("is_trashed", false);

      const breakdown: Record<string, number> = {
        photo: 0,
        video: 0,
        audio: 0,
        document: 0,
        archive: 0,
        other: 0
      };

      if (files) {
        files.forEach(f => {
          const cat = f.file_category || "other";
          breakdown[cat] = (breakdown[cat] || 0) + Number(f.size);
        });
      }

      const limit = profile?.storage_limit ? Number(profile.storage_limit) : defaultLimit;
      const used = profile?.storage_used ? Number(profile.storage_used) : 0;

      return {
        used,
        limit,
        fileCount: files ? files.length : 0,
        categoryBreakdown: breakdown
      };
    } else {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction("files", "readonly");
        const store = transaction.objectStore("files");
        const request = store.getAll();

        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const allFiles: FileItem[] = request.result || [];
          const userFiles = allFiles.filter(f => f.user_id === userId && !f.is_trashed);

          const breakdown: Record<string, number> = {
            photo: 0,
            video: 0,
            audio: 0,
            document: 0,
            archive: 0,
            other: 0
          };

          userFiles.forEach(f => {
            const cat = f.file_category || "other";
            breakdown[cat] = (breakdown[cat] || 0) + Number(f.size);
          });

          const totalUsed = userFiles.reduce((sum, f) => sum + f.size, 0);

          resolve({
            used: totalUsed,
            limit: defaultLimit,
            fileCount: userFiles.length,
            categoryBreakdown: breakdown
          });
        };
      });
    }
  }, 2 * 60 * 1000); // 2 minute TTL
  },


  // 20. Activity Logs
  async getActivityLogs(userId: string): Promise<ActivityLog[]> {
    return requestCache.dedup(cacheKeys.activity(userId), async () => {
    if (isConfigured) {
      const { data, error } = await supabase
        .from("activity_logs")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(30);

      if (error) throw error;
      return data || [];
    } else {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction("activity_logs", "readonly");
        const store = transaction.objectStore("activity_logs");
        const request = store.getAll();

        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const logs: ActivityLog[] = request.result || [];
          const userLogs = logs.filter(l => l.user_id === userId);
          userLogs.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
          resolve(userLogs.slice(0, 30));
        };
      });
    }
  }, 60 * 1000);
  },


  async addActivityLog(userId: string, action: string, details: string): Promise<void> {
    try {
      if (isConfigured) {
        await supabase
          .from("activity_logs")
          .insert({ user_id: userId, action, details });
      } else {
        const db = await openDB();
        const newLog = {
          id: "log_" + Math.random().toString(36).substring(2, 15),
          user_id: userId,
          action,
          details,
          created_at: new Date().toISOString()
        };

        const transaction = db.transaction("activity_logs", "readwrite");
        transaction.objectStore("activity_logs").add(newLog);
      }
    } catch (e) {
      console.warn("Log creation failed:", e);
    }
  },

  // Purge local data utility
  async clearAllData(): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(["files", "folders", "activity_logs"], "readwrite");
      transaction.objectStore("files").clear();
      transaction.objectStore("folders").clear();
      transaction.objectStore("activity_logs").clear();

      objectUrlCache.forEach((url) => URL.revokeObjectURL(url));
      objectUrlCache.clear();

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  },

  // ─── Hidden Files ────────────────────────────────────────────────────────────

  /** Return the localStorage key used to store the hidden-set for a user */
  _hiddenKey(userId: string): string {
    return `hidden_files_${userId}`;
  },

  /** Return the localStorage key used to store the hashed PIN for a user */
  _pinKey(userId: string): string {
    return `hidden_pin_${userId}`;
  },

  /** Simple non-cryptographic hash (good enough for local-only PIN gating) */
  _hashPin(pin: string): string {
    let hash = 0;
    for (let i = 0; i < pin.length; i++) {
      hash = ((hash << 5) - hash) + pin.charCodeAt(i);
      hash |= 0;
    }
    return `bdpin_${hash.toString(36)}`;
  },

  /** Returns true when a hidden-files PIN has already been configured */
  hasHiddenPassword(userId: string): boolean {
    return !!localStorage.getItem(fileService._pinKey(userId));
  },

  /** Set (or change) the PIN. Provide oldPin when changing an existing PIN. */
  setHiddenPassword(userId: string, newPin: string, oldPin?: string): boolean {
    const stored = localStorage.getItem(fileService._pinKey(userId));
    if (stored && oldPin === undefined) return false;           // already set, need old pin
    if (stored && fileService._hashPin(oldPin!) !== stored) return false; // wrong old pin
    localStorage.setItem(fileService._pinKey(userId), fileService._hashPin(newPin));
    return true;
  },

  /** Returns true when pin matches */
  verifyHiddenPassword(userId: string, pin: string): boolean {
    const stored = localStorage.getItem(fileService._pinKey(userId));
    if (!stored) return false;
    const hashed = fileService._hashPin(pin);
    // Constant-time comparison to prevent timing attacks (CWE-208)
    if (hashed.length !== stored.length) return false;
    let mismatch = 0;
    for (let i = 0; i < hashed.length; i++) {
      mismatch |= hashed.charCodeAt(i) ^ stored.charCodeAt(i);
    }
    return mismatch === 0;
  },

  /** Mark a file as hidden (stored client-side) */
  async hideFile(userId: string, fileId: string): Promise<void> {
    const key = fileService._hiddenKey(userId);
    const raw = localStorage.getItem(key);
    const set: string[] = raw ? JSON.parse(raw) : [];
    if (!set.includes(fileId)) set.push(fileId);
    localStorage.setItem(key, JSON.stringify(set));
    await fileService.addActivityLog(userId, "hide_file", `File hidden from view: ${fileId}`);
  },

  /** Remove hidden flag from a file */
  async unhideFile(userId: string, fileId: string): Promise<void> {
    const key = fileService._hiddenKey(userId);
    const raw = localStorage.getItem(key);
    const set: string[] = raw ? JSON.parse(raw) : [];
    localStorage.setItem(key, JSON.stringify(set.filter(id => id !== fileId)));
    await fileService.addActivityLog(userId, "unhide_file", `File restored from hidden: ${fileId}`);
  },

  /** Returns the set of hidden file IDs for a user */
  getHiddenFileIds(userId: string): string[] {
    const raw = localStorage.getItem(fileService._hiddenKey(userId));
    return raw ? JSON.parse(raw) : [];
  },

  /** Returns full FileItem list for hidden files */
  async getHiddenFiles(userId: string): Promise<FileItem[]> {
    const hiddenIds = fileService.getHiddenFileIds(userId);
    if (hiddenIds.length === 0) return [];
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("files", "readonly");
      const store = transaction.objectStore("files");
      const result: FileItem[] = [];
      const req = store.getAll();
      req.onsuccess = () => {
        const all: FileItem[] = req.result;
        all.forEach(f => {
          if (f.user_id === userId && hiddenIds.includes(f.id) && !f.is_trashed) {
            if (f.blob) {
              (f as any).objectUrl = getObjectURL(f.id, f.blob);
            }
            result.push(f);
          }
        });
        resolve(result);
      };
      req.onerror = () => reject(req.error);
    });
  },

  /** Returns whether a file is currently hidden */
  isFileHidden(userId: string, fileId: string): boolean {
    return fileService.getHiddenFileIds(userId).includes(fileId);
  },
};
