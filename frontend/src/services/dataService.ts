// Production: Vercel or Nginx proxies same-origin /api requests.
// Development: VITE_API_URL=http://localhost:5000 trong .env.local
const API_BASE = import.meta.env.DEV ? (import.meta.env.VITE_API_URL?.replace(/\/+$/, '') || '') : '';
const API_URL = `${API_BASE}/api/data`;

const getAuthHeaders = () => {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    'Authorization': token ? `Bearer ${token}` : ''
  };
};

const mapId = (item: any) => ({ ...item, id: item.id ?? item._id });

// --- ĐỊNH NGHĨA KIỂU DỮ LIỆU (TYPESCRIPT) ---
export interface Profile {
  name: string;
  avatarUrl: string;
  description: string;
  role: string[];
}

export interface Artwork {
  id: string;
  title: string;
  imageUrl: string;
  description: string;
  createdAt?: string;
}

export interface Project {
  id: string;
  name: string;
  painPoint: string;
  techStack: string[];
  imageUrl: string;
  liveLink?: string;
  sourceCode?: string;
  createdAt?: string;
}

export interface MessageData {
  id?: string;
  name: string;
  email: string;
  message: string;
  createdAt?: string;
  read?: boolean;
}

type MutationResult = { success: true } | { success: false; error: string };

const MAX_BODY_BYTES = 3 * 1024 * 1024;
const payloadError = 'Dữ liệu vượt giới hạn 3 MiB. Hãy giảm dung lượng ảnh hoặc dùng URL ảnh.';

async function request(path: string, options?: RequestInit) {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { cache: 'no-store', ...options });
  } catch {
    throw new Error('Không thể kết nối đến máy chủ.');
  }

  if (res.status === 401) {
    throw new Error('Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.');
  }
  if (res.status === 413) throw new Error(payloadError);
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(typeof data?.message === 'string' ? data.message : `API trả lỗi HTTP ${res.status}.`);
  }
  if (!data || typeof data !== 'object') throw new Error('API trả phản hồi không hợp lệ.');
  return data;
}

async function mutate(
  path: string,
  method: 'POST' | 'PUT' | 'DELETE',
  data?: object,
  authenticated = true
): Promise<MutationResult> {
  try {
    const body = data === undefined ? undefined : JSON.stringify(data);
    if (body && new TextEncoder().encode(body).byteLength > MAX_BODY_BYTES) {
      throw new Error(payloadError);
    }
    const result = await request(path, {
      method,
      headers: authenticated ? getAuthHeaders() : { 'Content-Type': 'application/json' },
      body
    });
    if (result.success !== true) {
      throw new Error(typeof result.message === 'string' ? result.message : 'API chưa xác nhận thao tác thành công.');
    }
    return { success: true };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Thao tác thất bại.' };
  }
}

async function getList<T>(path: string, strict = false, options?: RequestInit): Promise<T[]> {
  try {
    const data = await request(path, options);
    if (!Array.isArray(data)) throw new Error('API trả danh sách không hợp lệ.');
    return data.map(mapId);
  } catch (error) {
    if (strict) throw error;
    console.error(error);
    return [];
  }
}

async function getItem<T>(path: string, strict = false): Promise<T | null> {
  try {
    const data = await request(path);
    if (Array.isArray(data) || data.success === false) throw new Error('API trả dữ liệu không hợp lệ.');
    return mapId(data);
  } catch (error) {
    if (strict) throw error;
    return null;
  }
}

export const getProjects = (strict = false) => getList<Project>('/projects', strict);
export const getProjectById = (id: string) => getItem<Project>(`/projects/${id}`);
export const addProject = (data: Omit<Project, 'id'>) => mutate('/projects', 'POST', data);
export const updateProjectData = (id: string, data: Partial<Project>) => mutate(`/projects/${id}`, 'PUT', data);
export const deleteProjectData = (id: string) => mutate(`/projects/${id}`, 'DELETE');

export const getArtworks = (strict = false) => getList<Artwork>('/artworks', strict);
export const getArtworkById = (id: string) => getItem<Artwork>(`/artworks/${id}`);
export const addArtwork = (data: Omit<Artwork, 'id'>) => mutate('/artworks', 'POST', data);
export const updateArtworkData = (id: string, data: Partial<Artwork>) => mutate(`/artworks/${id}`, 'PUT', data);
export const deleteArtworkData = (id: string) => mutate(`/artworks/${id}`, 'DELETE');

export const getMessages = () => getList<MessageData>('/messages', true, { headers: getAuthHeaders() });
export const saveContactMessage = (data: MessageData) => mutate('/messages', 'POST', data, false);
export const updateMessageStatus = (id: string, read: boolean) => mutate(`/messages/${id}`, 'PUT', { read });
export const deleteMessageData = (id: string) => mutate(`/messages/${id}`, 'DELETE');

export const getProfile = (strict = false) => getItem<Profile>('/profile', strict);
export const updateProfile = (data: Profile) => mutate('/profile', 'PUT', data);
