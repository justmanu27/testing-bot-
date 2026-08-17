import { Dialog } from "@radix-ui/themes";
import React, { useState, useCallback, useEffect, useRef } from "react";
import CustomButton from "../../../../../elements/button";
import { EvaluationType } from "../../../../../utils/typesInterface";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi
} from "../../../../../elements/carousel"
import Image from "next/image";
import * as Tooltip from "@radix-ui/react-tooltip";
import { Download, Maximize2, Minimize2, Play, Pause, RotateCcw } from "lucide-react";

interface ViewReplayDetailsModalProps {
  evaluation: EvaluationType;
  isViewReplayDetailsModal: boolean;
  setIsViewReplayDetailsModal: (isViewReplayDetailsModal: boolean) => void;
  initialScreenshotIndex: number;
}

export const ViewReplayDetailsModal: React.FC<ViewReplayDetailsModalProps> = ({
  evaluation,
  isViewReplayDetailsModal,
  setIsViewReplayDetailsModal,
  initialScreenshotIndex,
}: ViewReplayDetailsModalProps) => {

  return (
    <Dialog.Root open={isViewReplayDetailsModal} onOpenChange={setIsViewReplayDetailsModal}>
      {evaluation?.interaction_type === "phone" ? (
        <ViewAudioReplayModal
          evaluation={evaluation}
        />
      ) : (
        <ViewScreenshotsModal
          evaluation={evaluation}
          initialScreenshotIndex={initialScreenshotIndex}
        />
      )}
    </Dialog.Root>
  );
};

interface ViewScreenshotsModalProps {
  evaluation: EvaluationType;
  initialScreenshotIndex: number;
}

const ViewScreenshotsModal: React.FC<ViewScreenshotsModalProps> = ({
  evaluation,
  initialScreenshotIndex,
}: ViewScreenshotsModalProps) => {
  const [api, setApi] = useState<CarouselApi | null>(null);
  const [screenshotIndex, setScreenshotIndex] = useState(initialScreenshotIndex);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const downloadScreenshot = () => {
    const screenshot = evaluation.screenshots?.[screenshotIndex];
    if (!screenshot) return;
    const link = document.createElement('a');
    const customFilename = `${evaluation.id.substring(0, 10)}-${screenshotIndex + 1}`;
    link.href = `/api/download/screenshot?path=${encodeURIComponent(screenshot)}&filename=${encodeURIComponent(customFilename)}`;
    link.click();
  }

  const onApiChange = useCallback((newApi: CarouselApi) => { setApi(newApi) }, []);

  useEffect(() => {
    if (!api) return;
    const onSelect = () => { setScreenshotIndex(api.selectedScrollSnap()) };
    api.on("select", onSelect);
    return () => { api.off("select", onSelect) };
  }, [api]);

  return (
    <Dialog.Content
      maxWidth={isFullscreen ? "100vw" : "60vw"}
      maxHeight={isFullscreen ? "100vh" : "90vh"}
      className={`transition-all duration-300 ease-in-out ${isFullscreen ? "!p-0" : ""}`}
      aria-describedby={undefined}
    >
      <Dialog.Title>
        <div className="border-b border-[#f5f5f5] dark:border-b dark:border-[#434447] h-[56px] flex items-center pl-5 pr-2 justify-between">
          <p className="text-black text-base font-semibold dark:text-white">
            View Replay Screenshots from Evaluation
          </p>
          <div className="flex items-center gap-4">
            <p className="text-black text-sm font-normal dark:text-white px-2">
              {`${screenshotIndex + 1} of ${evaluation.screenshots?.length || 0}`}
            </p>
            <Tooltip.Provider>
              <Tooltip.Root delayDuration={0}>
                <Tooltip.Trigger asChild>
                  <button
                    onClick={downloadScreenshot}
                    className="p-2 rounded-md hover:bg-[#f5f5f5] dark:hover:bg-[#434447]"
                  >
                    <Download size={16} />
                  </button>
                </Tooltip.Trigger>
                <Tooltip.Portal>
                  <Tooltip.Content
                    className="bg-black text-white text-sm px-3 py-2 rounded-lg"
                    sideOffset={5}
                  >
                    Download screenshot {screenshotIndex + 1}
                  </Tooltip.Content>
                </Tooltip.Portal>
              </Tooltip.Root>
            </Tooltip.Provider>
            <Tooltip.Provider>
              <Tooltip.Root delayDuration={0}>
                <Tooltip.Trigger asChild>
                  <button
                    onClick={() => setIsFullscreen(!isFullscreen)}
                    className="p-2 rounded-md hover:bg-[#f5f5f5] dark:hover:bg-[#434447]"
                    aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                  >
                    {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                  </button>
                </Tooltip.Trigger>
                <Tooltip.Portal>
                  <Tooltip.Content
                    className="bg-black text-white text-sm px-3 py-2 rounded-lg"
                    sideOffset={5}
                  >
                    {isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                  </Tooltip.Content>
                </Tooltip.Portal>
              </Tooltip.Root>
            </Tooltip.Provider>
          </div>
        </div>
      </Dialog.Title>

      <div className={`px-2 pb-2 ${isFullscreen ? "h-[calc(100vh-112px)]" : ""}`}>
        <Carousel
          startIndex={initialScreenshotIndex}
          className={`${isFullscreen ? "h-full" : ""}`}
          setApi={onApiChange}
        >
          <CarouselContent className={isFullscreen ? "h-full" : ""}>
            {evaluation.screenshots?.map((screenshot) => (
              <CarouselItem key={screenshot} className="flex items-center justify-center h-full">
                <Image
                  src={`${process.env.NEXT_PUBLIC_ROOT_API_URL || 'http://localhost:8000'}/storage/screenshots/${screenshot}`}
                  alt="Screenshot"
                  width={1920}
                  height={1080}
                  sizes="100vw"
                  style={{ width: '100%', height: 'auto', aspectRatio: '16/9' }}
                  className="rounded-lg border border-[#f5f5f5]"
                />
              </CarouselItem>
            ))}
          </CarouselContent>
          <CarouselPrevious
            size="icon"
            className={`absolute left-2 top-1/2 -translate-y-1/2 hover:bg-[#f5f5f5] dark:hover:bg-[#434447] border-black/60 disabled:border-black/20 dark:border-white/60 dark:disabled:border-white/20 bg-white/80 dark:bg-black/80`}
          />
          <CarouselNext
            size="icon"
            className={`absolute right-2 top-1/2 -translate-y-1/2 hover:bg-[#f5f5f5] dark:hover:bg-[#434447] border-black/60 disabled:border-black/20 dark:border-white/60 dark:disabled:border-white/20 bg-white/80 dark:bg-black/80`}
          />

        </Carousel>
      </div>

      <div className="border-t border-[#f5f5f5] dark:border-t dark:border-[#434447]">
        <div className="flex justify-end p-2">
          <Dialog.Close>
            <CustomButton
              onClick={() => { }}
              variant="outline"
              color="gray"
              className="dark:text-white"
            >
              Close
            </CustomButton>
          </Dialog.Close>
        </div>
      </div>
    </Dialog.Content>
  )
}

interface ViewAudioReplayModalProps {
  evaluation: EvaluationType;
}

const ViewAudioReplayModal: React.FC<ViewAudioReplayModalProps> = ({
  evaluation,
}: ViewAudioReplayModalProps) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isAudioLoaded, setIsAudioLoaded] = useState(false);
  const [isEnded, setIsEnded] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const audioUrl = `${process.env.NEXT_PUBLIC_ROOT_API_URL || 'http://localhost:8000'}/storage/audio/${evaluation.transcript_recording_id}`;

  const togglePlay = () => {
    if (audioRef.current) {
      if (isEnded) {
        // Reset to beginning and play
        audioRef.current.currentTime = 0;
        audioRef.current.play();
        setIsEnded(false);
        setIsPlaying(true);
      } else if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        audioRef.current.play();
        setIsPlaying(true);
      }
    }
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      const current = audioRef.current.currentTime;
      setCurrentTime(current);
      if (audioRef.current.duration > 0) {
        setProgress((current / audioRef.current.duration) * 100);
      }
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (audioRef.current) {
      const newTime = (parseInt(e.target.value) / 100) * (audioRef.current.duration || 0);
      audioRef.current.currentTime = newTime;
      setProgress(parseInt(e.target.value));
      setCurrentTime(newTime);
    }
  };

  const formatTime = (seconds: number) => {
    if (!isFinite(seconds) || seconds < 0) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  useEffect(() => {
    const audio = new Audio(audioUrl);
    audioRef.current = audio;

    const handleLoadedMetadata = () => {
      if (audio.duration && isFinite(audio.duration)) {
        setDuration(audio.duration);
        setIsAudioLoaded(true);
      }
    };

    const handleEnded = () => {
      setIsPlaying(false);
      setIsEnded(true);
    };

    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('ended', handleEnded);

    // Start loading the audio
    audio.load();

    return () => {
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
      audio.pause();
      audio.src = '';
    };
  }, [audioUrl]);

  return (
    <Dialog.Content
      maxWidth="60vw"
      maxHeight="90vh"
      className={`transition-all duration-300 ease-in-out`}
      aria-describedby={undefined}
    >
      <Dialog.Title>
        <div className="border-b border-[#f5f5f5] dark:border-b dark:border-[#434447] h-[56px] flex items-center pl-5 pr-2 justify-between">
          <p className="text-black text-base font-semibold dark:text-white">
            View Audio Replay from Evaluation
          </p>
          <div className="flex items-center gap-4">
            <Tooltip.Provider>
              <Tooltip.Root delayDuration={0}>
                <Tooltip.Trigger asChild>
                  <button
                    onClick={() => {
                      if (!evaluation.transcript_recording_id) return;
                      const link = document.createElement('a');
                      const customFilename = `${evaluation.id.substring(0, 10)}-audio`;
                      link.href = `/api/download/audio?path=${encodeURIComponent(evaluation.transcript_recording_id)}&filename=${encodeURIComponent(customFilename)}`;
                      link.click();
                    }}
                    className="p-2 rounded-md hover:bg-[#f5f5f5] dark:hover:bg-[#434447]"
                    tabIndex={-1}
                  >
                    <Download size={16} />
                  </button>
                </Tooltip.Trigger>
                <Tooltip.Portal>
                  <Tooltip.Content
                    className="bg-black text-white text-sm px-3 py-2 rounded-lg"
                    sideOffset={5}
                  >
                    Download audio recording
                  </Tooltip.Content>
                </Tooltip.Portal>
              </Tooltip.Root>
            </Tooltip.Provider>
          </div>
        </div>
      </Dialog.Title>

      <div className="p-6 flex flex-col items-center">
        <audio
          ref={audioRef}
          src={audioUrl}
          onTimeUpdate={handleTimeUpdate}
          className="hidden"
        />

        <div className="flex flex-row w-full items-end gap-6">
          <button
            onClick={togglePlay}
            className="mb-2 p-3 w-auto h-auto flex items-center justify-center bg-[#388AEB] hover:shadow-md rounded-full text-white transition-all duration-200"
          >
            {isEnded ? <RotateCcw size={16} /> : isPlaying ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <div className="flex flex-col w-full">
            <div className="relative w-full h-2 bg-black/20 dark:bg-black/60 rounded-lg overflow-hidden hover:shadow-md transition-all duration-200">
              <div
                className="absolute top-0 left-0 h-full bg-secondary dark:bg-white transition-all duration-150 ease-linear"
                style={{ width: `${progress}%` }}
              />
              <input
                type="range"
                min="0"
                max="100"
                value={progress}
                onChange={handleSeek}
                className="absolute w-full h-full opacity-0 cursor-pointer"
              />
            </div>

            <div className="flex flex-row justify-between mt-1">
              <span className="text-sm text-black dark:text-white">
                {formatTime(currentTime)}
              </span>
              <span className="text-sm text-black dark:text-white">
                {formatTime(duration)}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-[#f5f5f5] dark:border-t dark:border-[#434447]">
        <div className="flex justify-end p-2">
          <Dialog.Close>
            <CustomButton
              onClick={() => { }}
              variant="outline"
              color="gray"
              className="dark:text-white"
            >
              Close
            </CustomButton>
          </Dialog.Close>
        </div>
      </div>
    </Dialog.Content>
  )
}

