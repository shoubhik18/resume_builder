export interface UserDto {
  id: string;
  fullName: string;
  email: string;
  imageUrl?: string | null;
  role?: string | null;
}

export interface AuthSessionResponse {
  user: UserDto;
}

export interface AuthMessageResponse {
  message: string;
  user?: UserDto;
}

