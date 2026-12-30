import { StoryStage } from "@/modules/story/StoryStage";
import { VoiceStudio } from "@/modules/voices/components/VoiceStudio";

export default function Home() {
  return (
    <main>
      <StoryStage>
        <VoiceStudio />
      </StoryStage>
    </main>
  );
}
