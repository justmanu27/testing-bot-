import { NextResponse } from "next/server";

/**
 * Download audio recording from storage.
 * 
 * By default, fetches from the backend's local storage endpoint.
 * To use cloud storage (S3, GCS, etc.), modify the URL construction below.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const path = searchParams.get("path");
  const filename = searchParams.get("filename");

  if (!path) {
    return new NextResponse("Missing path parameter", { status: 400 });
  }

  // Fetch from backend storage endpoint
  const backendUrl = process.env.NEXT_PUBLIC_ROOT_API_URL || "http://localhost:8000";
  const storageUrl = `${backendUrl}/storage/audio/${path}`;

  try {
    const response = await fetch(storageUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch recording: ${response.statusText}`);
    }

    const buffer = await response.arrayBuffer();
    const headers = new Headers();
    headers.set("Content-Type", "audio/mpeg");
    headers.set("Content-Disposition", `attachment; filename="${filename}.mp3"`);

    return new NextResponse(buffer, {
      headers,
    });
  } catch (error) {
    console.error("Error downloading recording:", error);
    return new NextResponse("Failed to download recording", { status: 500 });
  }
}
